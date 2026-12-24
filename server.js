const express = require('express');
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.get('/lead-parser.mjs', (_req, res) => {
  res.type('application/javascript').sendFile(path.join(__dirname, 'extension', 'lead-parser.mjs'));
});
app.use(express.static(path.join(__dirname, 'public')));

const PORT = 3747;
const FORM_URL = 'https://www.snfwoundcare.com/webscraper';

let browser = null;
let page = null;

// Find Brave on Windows
const BRAVE_PATHS = [
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  (process.env.LOCALAPPDATA || '') + '\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
];

function findBrave() {
  for (const p of BRAVE_PATHS) {
    try { if (p && fs.existsSync(p)) return p; } catch (e) {}
  }
  return null;
}

async function getBrowser() {
  if (!browser || !browser.isConnected()) {
    const bravePath = findBrave();
    const opts = { headless: false, slowMo: 50 };
    if (bravePath) {
      opts.executablePath = bravePath;
      console.log('Using Brave:', bravePath);
    } else {
      console.log('Brave not found, falling back to bundled Chromium');
    }
    browser = await chromium.launch(opts);
  }
  return browser;
}

// Wait for POWR iframe
async function getPowrFrame(page) {
  await page.waitForSelector('iframe', { timeout: 15000 });
  await page.waitForTimeout(3000);
  const frames = page.frames();
  const powrFrame = frames.find(f => f.url().includes('powr.io') && f.url().includes('form-builder'));
  if (!powrFrame) throw new Error('POWR form frame not found. Make sure the page is fully loaded.');
  return powrFrame;
}

// Fill a single field
async function fillField(frame, selector, value) {
  if (!value) return false;
  try {
    const el = await frame.$(selector);
    if (el) {
      await el.click({ clickCount: 3 });
      await el.fill(String(value));
      return true;
    }
  } catch (e) {}
  return false;
}

// Core fill logic using exact field names from debug
async function fillForm(data) {
  const b = await getBrowser();

  if (!page || page.isClosed()) {
    const ctx = b.contexts()[0] || await b.newContext();
    page = await ctx.newPage();
  }

  try { await page.bringToFront(); } catch (e) {}

  if (!page.url().includes('snfwoundcare.com/webscraper')) {
    await page.goto(FORM_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  }

  try { await page.bringToFront(); } catch (e) {}

  const frame = await getPowrFrame(page);

  // Facility name
  await fillField(frame, 'input[name="40bade34_1566475208407"]', data.facility);

  // Company Type: SNF Facility (set by name + value to avoid click quirks)
  try {
    await frame.waitForSelector('input[name="6036c494_1566477354711"][value="SNF Facility"]', { timeout: 8000 });
    await frame.evaluate(() => {
      const el = document.querySelector('input[name="6036c494_1566477354711"][value="SNF Facility"]');
      if (!el) return;
      el.checked = true;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('click', { bubbles: true }));
    });
  } catch (e) {
    try { await frame.check('input[name="6036c494_1566477354711"][value="SNF Facility"]', { force: true }); } catch (e2) {}
  }

  // Number of Beds
  await fillField(frame, 'input[name="0fdc12ef_1566475555066"]', data.beds);

  // Number of Facilities: always 1
  await fillField(frame, 'input[name="9337f9bb_1566475588935"]', '1');

  // Phone
  await fillField(frame, 'input[name="1d375c92_1566475636535"]', data.phone);

  // Mailing Address + Zip
  await fillField(frame, 'input[name="af6e3d3a_1566475679218"]', data.address);

  // Corporate field: leave blank
  try { await frame.fill('textarea[name="6618eaac_1566475714942"]', ''); } catch (e) {}

  // Point of Contact SELECT (Administrator or DON)
  try {
    const sel = await frame.$('select[name="fe097e81_1566475799670"]');
    if (sel) {
      const opts = await sel.evaluate(el => [...el.options].map(o => ({ val: o.value, txt: o.text })));
      console.log('SELECT options:', opts);
      const match = opts.find(o => o.txt.toLowerCase().includes(data.poc_role.toLowerCase()));
      if (match) await frame.selectOption('select[name="fe097e81_1566475799670"]', { value: match.val });
    }
  } catch (e) { console.log('SELECT error:', e.message); }

  // POC Name
  await fillField(frame, 'input[name="f64438a1_1566475929713"]', data.poc_name);

  // POC Email
  await fillField(frame, 'input[name="f9ab0944_1566475945461"]', data.poc_email);

  // Auto-submit
  if (data.autoSubmit) {
    await page.waitForTimeout(500);
    try { await frame.click('#hiddenSubmitButton'); } catch (e) {}
  }

  return { ok: true };
}

// Inspect fields for debugging
async function inspectFields() {
  const b = await getBrowser();
  const ctx = b.contexts()[0] || await b.newContext();
  const pg = await ctx.newPage();
  await pg.goto(FORM_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const frame = await getPowrFrame(pg);
  const fields = await frame.evaluate(() => {
    return [...document.querySelectorAll('input, textarea, select')].map(el => ({
      tag: el.tagName,
      type: el.type || '',
      placeholder: el.placeholder || '',
      id: el.id || '',
      name: el.name || '',
    }));
  });
  await pg.close();
  return fields;
}

app.post('/fill', async (req, res) => {
  try {
    await fillForm(req.body);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.json({ ok: false, error: e.message });
  }
});

app.post('/inspect', async (req, res) => {
  try {
    const fields = await inspectFields();
    res.json({ ok: true, fields });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.post('/reset', async (req, res) => {
  try {
    if (page && !page.isClosed()) {
      await page.goto(FORM_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
    }
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.listen(PORT, () => {
  console.log('\nSNF Autofill running at http://localhost:' + PORT);
  console.log('Open that URL in your browser to use the app.\n');
});

process.on('exit', () => { if (browser) browser.close(); });
