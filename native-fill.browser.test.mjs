import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { fields, intended, master, parent, powr } from './extension/contract.mjs';

const parentOrigin = 'https://snf-parent.test';
const frameOrigin = 'https://powr-form.test';
const sentinel = 'Keep this synthetic value';
const oldEmail = 'old@example.test';
const lead = 'DON: Dana Sample dana@example.test\nADMIN: Alex Sample alex@example.test\n' +
  'Facility: Sample Home\nContact #: 2025550107\nAddress: 100 Sample Way, Testville, CA 00000\n# of beds: 42';
const don = {
  facility: 'Sample Home', company: true, beds: '42', count: '1', phone: '2025550107',
  address: '100 Sample Way, Testville, CA 00000', corporate: '',
  role: 'DON', name: 'Dana Sample', email: 'dana@example.test',
};
const admin = { ...don, role: 'Administrator', name: 'Alex Sample', email: 'alex@example.test' };
const names = Object.fromEntries(fields.map(([key, , name]) => [key, name]));

function iframe(identity, mode = '') {
  const query = new URLSearchParams({ ...identity, mode });
  return `<iframe src="${frameOrigin}${powr.path}?${query}"></iframe>`;
}

function fixture(mode) {
  if (mode === 'loading') return '<!doctype html><p>Loading</p>';
  const controls = fields.map(([key, , name, tag, types, choice]) => {
    const named = ` name="${name}"`;
    if (key === 'role') {
      return `<select${named}><option value="">Choose</option><option value="don-option">DON</option>
        <option value="admin-option">Administrator</option>
        ${mode === 'ambiguous-role' ? '<option>Other DON</option>' : ''}</select>`;
    }
    if (choice) {
      return `<input type="radio"${named} value="${choice}">
        <input type="radio"${named} value="Other" ${mode === 'other-company' ? 'checked hidden' : ''}>`;
    }
    if (tag === 'textarea') return `<textarea${named}></textarea>`;
    if (key !== 'email') return `<input type="${types[0]}"${named}>`;
    if (mode === 'missing-email') return '';
    const value = mode === 'occupied' || mode === 'master' ? oldEmail : '';
    const input = `<input type="email"${named} value="${value}" ${mode === 'readonly-email' ? 'readonly' : ''}>`;
    if (mode === 'hidden-email') return `<div style="opacity:0">${input}</div>`;
    if (mode === 'duplicate-email') return input + `<input type="hidden"${named}>`;
    return input;
  }).join('');

  return `<!doctype html><form>${controls}
    <input name="unknown-visible" value="${sentinel}">
    <input type="hidden" name="unknown-hidden" value="${sentinel}">
    <button id="visible-submit" type="submit">Submit</button>
    <button id="hiddenSubmitButton" type="submit" hidden>Hidden submit</button>
    </form><script>
      window.events = [];
      for (const type of ['input', 'change', 'click', 'submit']) {
        document.querySelector('form').addEventListener(type, event => {
          window.events.push([type, event.target.name || event.target.id, event.composed]);
          if (type === 'submit') event.preventDefault();
        });
      }
      const email = document.querySelector('[name="${names.email}"]');
      const facility = document.querySelector('[name="${names.facility}"]');
      if (${JSON.stringify(mode)} === 'late-rewrite') {
        email.addEventListener('change', () => setTimeout(() => { email.value = ''; }, 800));
      }
      if (${JSON.stringify(mode)} === 'transient-rewrite') {
        email.addEventListener('change', () => {
          const original = email.value;
          setTimeout(() => { email.value = ''; }, 50);
          setTimeout(() => { email.value = original; }, 800);
        });
      }
      if (${JSON.stringify(mode)} === 'mid-fill-change') {
        facility.addEventListener('change', () => { email.value = '${oldEmail}'; });
      }
    </script>`;
}

async function open(t, granted = true, modelGrant = false) {
  const temp = await mkdtemp(join(tmpdir(), 'snf-native-fill-'));
  const extension = join(temp, 'extension');
  let context;
  t.after(async () => {
    await context?.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
  });
  await cp(new URL('./extension/', import.meta.url), extension, { recursive: true });
  const contractPath = join(extension, 'contract.mjs');
  const contract = await readFile(contractPath, 'utf8');
  await writeFile(contractPath, contract.replace(parent.origin, parentOrigin).replace(powr.origin, frameOrigin));
  const manifestPath = join(extension, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'webNavigation']);
  assert.deepEqual(manifest.optional_host_permissions, [powr.origin + '/*']);
  assert.equal(manifest.host_permissions, undefined);
  // Emulate action invocation and the prior browser grant in a disposable copy.
  manifest.host_permissions = [parentOrigin + '/*'];
  manifest.optional_host_permissions = [frameOrigin + '/*'];
  if (granted) manifest.host_permissions.push(...manifest.optional_host_permissions);
  await writeFile(manifestPath, JSON.stringify(manifest));

  context = await chromium.launchPersistentContext(join(temp, 'profile'), {
    channel: 'chromium',
    args: ['--disable-background-networking', '--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  const page = context.pages()[0];
  await page.goto('chrome://extensions/');
  const id = await page.locator('extensions-item').evaluate(element => element.id);
  const popup = await context.newPage();
  const popupUrl = 'chrome-extension://' + id + '/popup.html';
  const unexpectedRequests = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === parentOrigin) {
      const mode = url.searchParams.get('mode') || '';
      let body = iframe(master, 'master');
      if (mode === 'nested') body += '<iframe src="/nest"></iframe>';
      else if (url.pathname === '/nest') body = iframe(intended);
      else body += iframe(intended, mode);
      if (mode === 'duplicate') body += iframe(intended);
      if (mode === 'unknown') body += iframe({ ...intended, compId: 'unknown' });
      if (mode === 'repeated-identity') body += iframe({ ...intended, compId: 'unknown' })
        .replace('mode=', 'compId=' + intended.compId + '&mode=');
      return route.fulfill({ contentType: 'text/html', body });
    }
    if (url.origin === frameOrigin && url.pathname === powr.path) {
      return route.fulfill({ contentType: 'text/html', body: fixture(url.searchParams.get('mode')) });
    }
    if (url.protocol === 'chrome-extension:' && url.hostname === id) return route.continue();
    if (url.protocol === 'http:' || url.protocol === 'https:') unexpectedRequests.push(url.origin);
    return route.abort();
  });
  if (modelGrant) {
    await popup.addInitScript(origin => {
      if (!location.href.endsWith('/popup.html')) return;
      const contains = chrome.permissions.contains.bind(chrome.permissions);
      const permission = { origins: [origin + '/*'] };
      chrome.permissions.contains = async query =>
        localStorage.getItem('fixture-grant') === 'true' && await contains(query);
      chrome.permissions.request = async () => {
        localStorage.setItem('fixture-grant', 'true');
        return true;
      };
      chrome.permissions.onRemoved.addListener = callback => {
        window.revokeFixtureGrant = () => {
          localStorage.removeItem('fixture-grant');
          callback(permission);
        };
      };
    }, frameOrigin);
  }
  popup.setDefaultTimeout(6000);

  async function settled() {
    await popup.waitForFunction(() => document.querySelector('.app')?.getAttribute('aria-busy') === 'false');
    return popup.locator('#status').textContent();
  }

  async function reopen() {
    await popup.goto(popupUrl);
    return settled();
  }

  async function visit(mode = '', path = parent.path, reopenPopup = true) {
    await page.goto(parentOrigin + path + '?mode=' + mode);
    await page.bringToFront();
    if (reopenPopup) await reopen();
    return page.frame({ url: url => url.searchParams.get('compId') === intended.compId });
  }

  async function paste(text) {
    // Keep the fixture tab active while interacting with the separate popup test page.
    await popup.locator('#rawInput').evaluate((element, value) => {
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
  }

  async function press(id) {
    await popup.locator(id).evaluate(element => element.click());
    return settled();
  }

  return { popup, page, visit, paste, press, reopen, settled, unexpectedRequests, rows: () => popup.locator('#log div').allTextContents() };
}

function field(frame, key) {
  const [, , name, tag, , choice] = fields.find(([fieldKey]) => fieldKey === key);
  return frame.locator(tag + '[name="' + name + '"]' + (choice ? '[value="' + choice + '"]' : ''));
}

async function assertRecord(frame, record) {
  for (const [key] of fields) {
    const control = field(frame, key);
    if (key === 'company') assert.equal(await control.isChecked(), record.company, key);
    else if (key === 'role') assert.equal(await control.locator('option:checked').textContent(), record.role, key);
    else assert.equal(await control.inputValue(), record[key], key);
  }
}

const events = frame => frame.evaluate(() => window.events);

test('production popup fills both roles and clears stale mapped values only with confirmation', async t => {
  const { page, popup, visit, paste, press, rows, unexpectedRequests } = await open(t);
  const frame = await visit();
  const other = page.frame({ url: url => url.searchParams.get('compId') === master.compId });
  await paste(lead);
  assert.match(await press('#btnDon'), /^Fill verified/);
  await assertRecord(frame, don);
  assert.equal((await rows()).length, 10);
  const written = Object.keys(names).filter(key => key !== 'corporate');
  assert.deepEqual(await events(frame),
    written.flatMap(key => [['input', names[key], true], ['change', names[key], false]]));

  assert.match(await press('#btnAdmin'), /already contains mapped values/);
  await assertRecord(frame, don);
  assert.equal(await popup.locator('#confirmOverwrite').isVisible(), true);
  assert.match(await press('#cancelOverwrite'), /cancelled/);
  await assertRecord(frame, don);
  assert.match(await press('#btnAdmin'), /already contains mapped values/);
  assert.match(await press('#confirmOverwrite'), /^Fill verified/);
  await assertRecord(frame, admin);

  await field(frame, 'name').fill('Manual Synthetic Edit');
  await field(frame, 'corporate').fill('Old Corporate');
  await field(frame, 'email').focus();
  assert.equal(await field(frame, 'name').inputValue(), 'Manual Synthetic Edit');
  await paste('DON: Dana Sample\nFacility: Sample Home');
  assert.equal(await popup.locator('#leadWarning').isVisible(), false);
  assert.match(await press('#btnDon'), /already contains mapped values/);
  assert.equal(await field(frame, 'name').inputValue(), 'Manual Synthetic Edit');
  assert.equal(await field(frame, 'email').inputValue(), admin.email);
  assert.match(await press('#confirmOverwrite'), /^Fill verified/);
  await assertRecord(frame, { ...don, phone: '', address: '', beds: '', email: '' });
  for (const label of ['Contact email', 'Phone', 'Mailing address and ZIP', 'Number of beds', 'Corporate']) {
    assert.ok((await rows()).includes(label + ': written, blank verified'));
  }

  assert.equal(await frame.locator('[name="unknown-visible"]').inputValue(), sentinel);
  assert.equal(await frame.locator('[name="unknown-hidden"]').inputValue(), sentinel);
  assert.equal(await field(other, 'email').inputValue(), oldEmail);
  assert.deepEqual(await events(other), []);
  assert.equal((await events(frame)).some(([type]) => type === 'submit' || type === 'click'), false);
  assert.deepEqual(unexpectedRequests, []);
});

test('production popup retains parser warnings, role ownership, and literal placeholder handling', async t => {
  const { popup, visit, paste, press } = await open(t);
  const conflicting = 'dana@example.test\tDON:\tDana Sample\tother@example.test\n' +
    'ADMIN: Alex Sample alex@example.test\nFacility: Sample Home';
  let frame = await visit();
  await paste(conflicting);
  assert.match(await popup.locator('#leadWarning').textContent(), /DON email.*(?:ambiguous|conflicting|competing|multiple)/i);
  assert.equal(await popup.locator('#btnDon').isDisabled(), true);
  assert.equal(await popup.locator('#btnAdmin').isEnabled(), true);
  assert.match(await press('#btnDon'), /Correct the pasted lead/);
  assert.deepEqual(await events(frame), []);
  assert.match(await press('#btnAdmin'), /^Fill verified/);
  assert.equal(await field(frame, 'email').inputValue(), admin.email);
  await paste(lead);
  assert.equal(await popup.locator('#leadWarning').isVisible(), false);
  assert.match(await press('#btnDon'), /already contains mapped values/);
  assert.match(await press('#confirmOverwrite'), /^Fill verified/);
  await assertRecord(frame, don);

  frame = await visit();
  const placeholder = await popup.locator('#rawInput').getAttribute('placeholder');
  await paste(placeholder);
  assert.match(await press('#btnDon'), /^Fill verified/);
  assert.equal(await field(frame, 'name').inputValue(), 'Jane Doe');
  assert.equal(await field(frame, 'email').inputValue(), '');
  assert.match(await press('#btnAdmin'), /already contains mapped values/);
  assert.match(await press('#confirmOverwrite'), /^Fill verified/);
  assert.equal(await field(frame, 'name').inputValue(), 'John Smith');
  assert.equal(await field(frame, 'email').inputValue(), 'admin@example.test');

  frame = await visit();
  await paste(placeholder.replace('ADMIN:', 'ADMIN:\t'));
  assert.match(await press('#btnAdmin'), /^Fill verified/);
  assert.equal(await field(frame, 'name').inputValue(), 'John Smith');
  assert.equal(await field(frame, 'email').inputValue(), 'admin@example.test');
  assert.equal(await field(frame, 'beds').inputValue(), '100');

  assert.ok(placeholder.includes(' # of beds:'));
  for (const separator of ['\t', '\n']) {
    frame = await visit();
    await paste(placeholder.replace(' # of beds:', separator + 'Note:Info verified # of beds:'));
    assert.match(await press('#btnAdmin'), /^Fill verified/);
    await assertRecord(frame, {
      facility: 'Name', company: true, beds: '100', count: '1', phone: '555-000-0000',
      address: '123 Main St, City, ST 00000', corporate: '',
      role: 'Administrator', name: 'John Smith', email: 'admin@example.test',
    });
  }

  frame = await visit();
  await paste('Note:\t"Line one\nLine two"\njohn@example.com ADMIN:John Doe\nFacility:Sample Home');
  assert.match(await press('#btnAdmin'), /^Fill verified/);
  await assertRecord(frame, {
    facility: 'Sample Home', company: true, beds: '', count: '1', phone: '', address: '',
    corporate: '', role: 'Administrator', name: 'John Doe', email: 'john@example.com',
  });
});

test('popup blocks both roles for unresolved emails and fills corrected compact prefixes', async t => {
  const { popup, visit, paste, press } = await open(t);
  let frame = await visit();
  const compact = 'dana@example.test DON:Dana Sample alex@example.test\tADMIN:Alex Sample Facility:Sample Home';
  for (const unresolved of [
    compact.replace('alex@example.test', 'first@example.test second@example.test'),
    'DON:Dana Sample alex@example.test\tADMIN:Alex Sample Facility:Sample Home',
    'ADMIN:Alex Sample dana@example.test\tDON:Dana Sample Facility:Sample Home',
  ]) {
    await paste(unresolved);
    const warning = await popup.locator('#leadWarning').textContent();
    assert.match(warning, /DON email[^.]*ambiguous/i);
    assert.match(warning, /Administrator email[^.]*ambiguous/i);
    for (const button of ['#btnDon', '#btnAdmin']) {
      assert.equal(await popup.locator(button).isDisabled(), true, button);
      assert.match(await press(button), /Correct the pasted lead/);
    }
    assert.equal(await popup.locator('#rawInput').isEnabled(), true);
    assert.deepEqual(await events(frame), []);
  }

  await paste(compact);
  assert.equal(await popup.locator('#leadWarning').isVisible(), false);
  assert.equal(await popup.locator('#btnDon').isEnabled(), true);
  assert.equal(await popup.locator('#btnAdmin').isEnabled(), true);
  assert.match(await press('#btnDon'), /^Fill verified/);
  await assertRecord(frame, { ...don, beds: '', phone: '', address: '' });
  assert.match(await press('#btnAdmin'), /already contains mapped values/);
  assert.match(await press('#confirmOverwrite'), /^Fill verified/);
  await assertRecord(frame, { ...admin, beds: '', phone: '', address: '' });

  frame = await visit();
  await paste('Note: Verified\nalex@example.test ADMIN:Alex Sample\nFacility:Sample Home');
  assert.match(await press('#btnAdmin'), /^Fill verified/);
  await assertRecord(frame, { ...admin, beds: '', phone: '', address: '' });
});

async function assertLeadControls(popup, disabled) {
  for (const id of ['#rawInput', '#btnDon', '#btnAdmin']) {
    assert.equal(await popup.locator(id).isDisabled(), disabled, id);
  }
}

test('popup gates lead entry on open and keeps it blocked when permission is declined', async t => {
  const { popup, visit, press, settled } = await open(t, false);
  const frame = await visit();
  assert.match(await settled(), /^Grant POWR access/);
  await assertLeadControls(popup, true);
  assert.equal(await popup.locator('#grant').isVisible(), true);
  // Model the native permission prompt response while keeping real contains() and scripting.
  await popup.evaluate(() => {
    chrome.permissions.request = async permission => {
      window.requestedPermission = permission;
      return false;
    };
  });
  assert.match(await press('#grant'), /POWR access was declined/);
  assert.deepEqual(await popup.evaluate(() => window.requestedPermission), { origins: [frameOrigin + '/*'] });
  await assertLeadControls(popup, true);
  assert.equal(await popup.locator('#grant').isVisible(), true);
  assert.deepEqual(await events(frame), []);
});

test('popup rechecks on grant, revocation, and reopening without retaining or filling a lead', async t => {
  const { popup, visit, press, reopen, settled, paste } = await open(t, true, true);
  await visit('', '/unexpected');
  assert.match(await settled(), /Open the SNF Wound Care webscraper/);
  await assertLeadControls(popup, true);
  assert.equal(await popup.locator('#grant').isVisible(), false);

  const frame = await visit('loading');
  assert.match(await settled(), /^Grant POWR access/);
  assert.match(await press('#grant'), /POWR access granted.*Waiting for a single verified POWR form/);
  assert.equal(await popup.locator('#grant').isVisible(), false);
  await assertLeadControls(popup, true);

  await frame.setContent(fixture(''));
  await popup.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Ready.'));
  await assertLeadControls(popup, false);
  assert.deepEqual(await events(frame), []);

  await paste(lead);
  assert.match(await reopen(), /^Ready/);
  assert.equal(await popup.locator('#rawInput').inputValue(), '');
  await paste(lead);
  await popup.evaluate(() => window.revokeFixtureGrant());
  assert.match(await settled(), /^Grant POWR access/);
  await assertLeadControls(popup, true);
  assert.match(await press('#grant'), /^Ready/);
  await assertLeadControls(popup, false);
  assert.deepEqual(await events(frame), []);
  assert.match(await press('#btnDon'), /^Fill verified/);
});

test('production popup refuses changed overwrite state, ambiguous frames, and unsafe controls', async t => {
  const { popup, visit, paste, press, rows, settled } = await open(t);
  let frame = await visit('occupied');
  await paste(lead);
  assert.match(await press('#btnDon'), /already contains mapped values/);
  await field(frame, 'name').fill('New Manual Edit');
  assert.match(await press('#confirmOverwrite'), /Form values changed/);
  assert.equal(await field(frame, 'name').inputValue(), 'New Manual Edit');
  assert.equal(await field(frame, 'facility').inputValue(), '');

  assert.match(await press('#btnDon'), /already contains mapped values/);
  await paste(lead.replace('Sample Home', 'New Sample Home'));
  assert.equal(await popup.locator('#confirmOverwrite').isVisible(), false);
  assert.match(await press('#btnDon'), /already contains mapped values/);
  frame = await visit('occupied', parent.path, false);
  assert.match(await press('#confirmOverwrite'), /iframe changed/);
  assert.deepEqual(await events(frame), []);

  for (const mode of ['duplicate', 'unknown', 'repeated-identity', 'nested']) {
    frame = await visit(mode);
    assert.match(await settled(), /single verified POWR form/, mode);
    await assertLeadControls(popup, true);
    assert.deepEqual(await events(frame), []);
  }
  frame = await visit('', '/unexpected');
  assert.match(await settled(), /Open the SNF Wound Care webscraper/);
  assert.deepEqual(await events(frame), []);

  for (const [mode, reason] of [
    ['hidden-email', 'Contact email: hidden or not rendered'],
    ['missing-email', 'Contact email: missing control'],
    ['duplicate-email', 'Contact email: duplicate control'],
    ['readonly-email', 'Contact email: read-only'],
    ['ambiguous-role', 'Contact role: expected one enabled option for each role'],
    ['other-company', 'Company type (SNF Facility): another company choice is selected'],
  ]) {
    frame = await visit(mode);
    assert.match(await settled(), /^Ready\..*choose a fill action to check all 10 mapped controls/i, mode);
    await paste(lead);
    assert.match(await press('#btnDon'), /Preflight failed. No fields were changed./, mode);
    assert.ok((await rows()).includes(reason));
    assert.deepEqual(await events(frame), []);
  }
});

test('production popup reports partial writes and both delayed read-back samples', async t => {
  const { visit, paste, press, rows } = await open(t);
  const drifted = await visit('mid-fill-change');
  await paste(lead);
  assert.match(await press('#btnDon'), /^Fill incomplete/);
  assert.ok((await rows()).includes('Contact email: control or value changed during fill / read-back mismatch'));
  assert.equal(await field(drifted, 'name').inputValue(), '');
  assert.equal(await field(drifted, 'email').inputValue(), oldEmail);
  assert.deepEqual(await events(drifted), [['input', names.facility, true], ['change', names.facility, false]]);

  const late = await visit('late-rewrite');
  await paste(lead);
  assert.match(await press('#btnDon'), /Fill incomplete. 9 of 10 fields verified/);
  assert.ok((await rows()).includes('Contact email: written / read-back mismatch'));
  assert.equal(await field(late, 'email').inputValue(), '');
  assert.equal(await field(late, 'name').inputValue(), don.name);

  const transient = await visit('transient-rewrite');
  await paste(lead);
  assert.match(await press('#btnDon'), /Fill incomplete. 9 of 10 fields verified/);
  assert.ok((await rows()).includes('Contact email: written / first check: read-back mismatch'));
  assert.equal(await field(transient, 'email').inputValue(), don.email);
});
