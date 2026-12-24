import { parseLead } from './lead-parser.mjs';
import { fields, frameOrigin, frameUrl, parentOrigin, parentPages } from './fixture.mjs';

const lead = document.querySelector('#lead');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const buttons = [...document.querySelectorAll('button')];
const frameAccess = { origins: [frameOrigin + '/*'] };

// This function is serialized by Chrome and runs in the target's isolated world.
function visitForm(url, origin, updates) {
  const forms = document.querySelectorAll('form[data-native-fill-fixture]');
  if (location.href !== url || location.ancestorOrigins.length !== 1 ||
      location.ancestorOrigins[0] !== origin || forms.length !== 1) return null;
  if (!updates) return true;

  const controls = updates.map(([label, selector, value]) => {
    const matches = [...forms[0].querySelectorAll(selector)];
    const control = matches.length === 1 ? matches[0] : null;
    const editable = control && !control.matches(':disabled') && !control.readOnly;
    return { label, selector, value, control, editable };
  });

  // A missing or unwritable email must not leave a new name paired with an old email.
  const unavailable = controls.some(({ editable }) => !editable);
  if (unavailable) {
    return controls.map(({ label, editable }) =>
      [label, editable ? 'skipped' : 'missing, duplicate, or read-only']);
  }

  for (const { control, value } of controls) {
    if (typeof value === 'boolean') control.checked = value;
    else control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  }

  return controls.map(({ label, selector, value, control }) => {
    const current = forms[0].querySelectorAll(selector);
    const actual = typeof value === 'boolean' ? control.checked : control.value;
    const verified = control.isConnected && current.length === 1 && current[0] === control && actual === value;
    return [label, verified ? (value === '' ? 'blank verified' : 'filled and verified') : 'read-back mismatch'];
  });
}

async function findTarget() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || tab.pendingUrl || !parentPages.has(tab.url)) {
    throw new Error('Open a spike fixture page in the active tab.');
  }
  const frames = await chrome.webNavigation.getAllFrames({ tabId: tab.id });
  const parent = frames?.find(frame => frame.frameId === 0 && frame.url === tab.url &&
    !frame.errorOccurred && frame.documentLifecycle === 'active');
  if (!parent) throw new Error('The fixture page is unavailable or navigating.');
  const matches = frames.filter(frame => frame.parentDocumentId === parent.documentId &&
    frame.url === frameUrl && !frame.errorOccurred && frame.documentLifecycle === 'active');
  if (matches.length !== 1) {
    throw new Error(`Expected one matching iframe. Found ${matches.length}.`);
  }
  return { tabId: tab.id, documentIds: [matches[0].documentId] };
}

async function inject(target, updates) {
  const [execution] = await chrome.scripting.executeScript({
    target,
    func: visitForm,
    args: [frameUrl, parentOrigin, updates],
  });
  if (!execution?.result) throw new Error('The target document failed the mock form check.');
  return execution.result;
}

async function fill(role) {
  const { fields: parsed, issues } = parseLead(lead.value);
  const blockingIssues = issues.filter(issue => !issue.role || issue.role === role);
  if (blockingIssues.length) {
    throw new Error('Correct the pasted lead. ' +
      blockingIssues.map(issue => `${issue.field} — ${issue.message}`).join(' '));
  }
  const name = parsed[role + '_name'];
  if (!parsed.facility || !name) throw new Error('Facility and selected contact name are required.');
  if (!await chrome.permissions.contains(frameAccess)) {
    throw new Error('Grant mock iframe access before filling.');
  }

  const target = await findTarget();
  await inject(target, null);
  const latest = await findTarget();
  if (latest.tabId !== target.tabId || latest.documentIds[0] !== target.documentIds[0]) {
    throw new Error('The active tab or target iframe changed.');
  }

  const values = {
    ...parsed,
    company: true,
    count: '1',
    corporate: '',
    role: role === 'don' ? 'DON' : 'Administrator',
    name,
    email: parsed[role + '_email'],
  };
  const updates = fields.map(([label, tag, fieldName, key]) => {
    const selector = `${tag}[name="${fieldName}"]`;
    return [label, key === 'company' ? selector + '[value="SNF Facility"]' : selector, values[key]];
  });
  const outcome = await inject(target, updates);
  for (const [label, result] of outcome) {
    const item = document.createElement('li');
    item.textContent = label + ' — ' + result;
    results.append(item);
  }
  status.textContent = outcome.every(([, result]) => result.endsWith('verified'))
    ? 'Fill verified. Review the mock form.'
    : 'Fill incomplete. Review all fields before proceeding.';
}

for (const button of buttons) {
  button.addEventListener('click', async () => {
    buttons.forEach(control => { control.disabled = true; });
    results.replaceChildren();
    status.textContent = '';
    try {
      if (button.dataset.role) await fill(button.dataset.role);
      else status.textContent = await chrome.permissions.request(frameAccess)
        ? 'Mock iframe access granted.'
        : 'Mock iframe access was declined.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      buttons.forEach(control => { control.disabled = false; });
    }
  });
}
