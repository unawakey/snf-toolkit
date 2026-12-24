const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const origin = 'http://localhost:3747';
const ambiguityWarning = /ambiguous|conflicting|competing|multiple (?:possible )?emails/i;
const files = new Map([
  ['/', ['public/index.html', 'text/html']],
  ['/lead-parser.mjs', ['extension/lead-parser.mjs', 'application/javascript']],
]);

const facility = '\nFacility: Sample Home\nContact #: 555-0100\n# of beds: 100';
const missing = 'DON: Jane Smith\njohn@example.com\nADMIN: John Doe' + facility;
const conflicting = 'jane@example.com\tDON:\tJane Smith\tother@example.com\njohn@example.com\nADMIN: John Doe' + facility;

async function openWeb(browser, t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  // Serve workspace files and intercept requests entirely inside the browser.
  // No local server or external form is contacted.
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/fill' && route.request().method() === 'POST') {
      return route.fulfill({ json: { ok: true } });
    }
    const file = files.get(url.pathname);
    if (!file) return route.abort();
    const [filename, contentType] = file;
    const body = await readFile(path.join(__dirname, filename));
    return route.fulfill({ body, contentType });
  });

  const page = await context.newPage();
  page.setDefaultTimeout(2500);
  const fills = [];
  page.on('request', (request) => {
    if (request.url() === origin + '/fill' && request.method() === 'POST') fills.push(request.postDataJSON());
  });

  const moduleUrl = origin + '/lead-parser.mjs';
  const [moduleResponse] = await Promise.all([
    page.waitForResponse(response => response.url() === moduleUrl),
    page.goto(origin + '/'),
  ]);
  assert.equal(moduleResponse.status(), 200);
  assert.deepStrictEqual(await moduleResponse.body(), await readFile(path.join(__dirname, 'extension', 'lead-parser.mjs')));
  const raw = page.locator('#rawInput');
  return {
    page, raw, fills,
    async paste(text) {
      await raw.fill(text);
      await page.locator('#parseBtn').click();
    },
  };
}

async function fill(page, buttonId) {
  const request = page.waitForRequest((req) => req.url() === origin + '/fill' && req.method() === 'POST');
  const [sent] = await Promise.all([request, page.locator(buttonId).click()]);
  return sent.postDataJSON();
}

function assertContact(payload, role, name, email) {
  assert.deepStrictEqual(
    { role: payload.poc_role, name: payload.poc_name, email: payload.poc_email, autoSubmit: payload.autoSubmit },
    { role, name, email, autoSubmit: false },
  );
}

test('offline legacy web interface', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  await t.test('fills both roles from the literal placeholder', async (t) => {
    const { page, raw, paste } = await openWeb(browser, t);
    const placeholder = await raw.getAttribute('placeholder');
    assert.ok(placeholder);
    await paste(placeholder);
    const don = await fill(page, '#btnDon');
    assertContact(don, 'DON', 'Jane Doe', 'don@facility.net');
    assertContact(await fill(page, '#btnAdmin'), 'Administrator', 'John Smith', 'admin@facility.net');
    assert.equal(don.note, 'Info verified');
  });

  await t.test('allows an ordinary missing email', async (t) => {
    const { page, paste } = await openWeb(browser, t);
    await paste(missing);
    assertContact(await fill(page, '#btnDon'), 'DON', 'Jane Smith', '');
    assert.equal(await page.getByText(ambiguityWarning).first().isVisible(), false);
  });

  await t.test('keeps a conflicting email unresolved until correction', async (t) => {
    const { page, paste, fills } = await openWeb(browser, t);
    await paste(conflicting);
    assertContact(await fill(page, '#btnAdmin'), 'Administrator', 'John Doe', 'john@example.com');

    const donButton = page.locator('#btnDon');
    if (await donButton.isEnabled()) await donButton.click();
    const warned = await page.getByText(ambiguityWarning).first().waitFor().then(() => true, () => false);
    assert.deepStrictEqual(
      { warned, filledRoles: fills.map(({ poc_role }) => poc_role) },
      { warned: true, filledRoles: ['Administrator'] },
    );

    await page.locator('#f_don_email').fill('jane@example.com');
    assertContact(await fill(page, '#btnDon'), 'DON', 'Jane Smith', 'jane@example.com');
  });

  await t.test('web requires a valid edit to the affected field and reopens a cleared issue', async (t) => {
    const { page, paste, fills } = await openWeb(browser, t);
    await paste(conflicting);
    const email = page.locator('#f_don_email');
    const warning = page.locator('#f_don_email_issue');

    assert.equal(await warning.isVisible(), true);
    assert.equal(await email.getAttribute('aria-describedby'), 'f_don_email_issue');
    await page.locator('#f_admin_name').fill('John Sample');
    await email.fill('invalid');
    await page.locator('#btnDon').click();
    assert.equal(await warning.isVisible(), true);
    assert.equal(fills.length, 0);

    await email.fill('jane@example.com');
    assert.equal(await warning.isVisible(), false);
    assertContact(await fill(page, '#btnDon'), 'DON', 'Jane Smith', 'jane@example.com');

    await email.fill('');
    await page.locator('#btnDon').click();
    assert.equal(await warning.isVisible(), true);
    assert.equal(fills.length, 1);

    await paste(missing);
    assert.equal(await warning.count(), 0);
    assertContact(await fill(page, '#btnDon'), 'DON', 'Jane Smith', '');
  });

  for (const [name, separator] of [['tab', '\t'], ['LF', '\n']]) {
    await t.test('web sends the B3 note and beds after ' + name + ' before Note', async (t) => {
      const { page, raw, paste } = await openWeb(browser, t);
      const placeholder = await raw.getAttribute('placeholder');
      assert.match(placeholder, / Note:/);
      await paste(placeholder.replace(' Note:', separator + 'Note:'));
      assert.deepStrictEqual(await fill(page, '#btnDon'), {
        facility: 'Name', phone: '555-000-0000', address: '123 Main St, City, ST 00000', beds: '100', note: 'Info verified',
        poc_role: 'DON', poc_name: 'Jane Doe', poc_email: 'don@facility.net', autoSubmit: false,
      });
    });
  }

  await t.test('web payload preserves a quoted note line break, tab and label text', async (t) => {
    const { page, paste } = await openWeb(browser, t);
    await paste('DON: Jane Smith' + facility + '\nNote:\t"Line one\r\nADMIN: verify\t""next week"""');
    const payload = await fill(page, '#btnDon');
    assert.equal(payload.note, 'Line one\nADMIN: verify\t"next week"');
    assertContact(payload, 'DON', 'Jane Smith', '');

    const edited = payload.note + '\nOperator review\tcomplete';
    await page.locator('#f_note').fill(edited);
    assert.equal((await fill(page, '#btnDon')).note, edited);
  });
});
