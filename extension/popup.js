import { parseLead } from './lead-parser.mjs';
import { fields, intended, parent, powr } from './contract.mjs';
import { findFrames } from './target.mjs';
import { fillForm } from './fill-form.mjs';

const frameAccess = { origins: [powr.origin + '/*'] };
const readyStatus = 'Ready. Paste a lead and choose a fill action to check all 10 mapped controls.';
const rawInput = document.getElementById('rawInput');
const donButton = document.getElementById('btnDon');
const adminButton = document.getElementById('btnAdmin');
const grantButton = document.getElementById('grant');
const overwriteActions = document.getElementById('overwriteActions');
const results = document.getElementById('log');
const status = document.getElementById('status');
const app = document.querySelector('.app');
let pending = null;
let busy = false;
let readiness = 'checking';
let retry;
let refreshRequired = false;

function setStatus(message, tone = 'neutral') {
  status.dataset.tone = tone;
  if (status.textContent !== message) status.textContent = message;
}

function hasBlockingIssue(issues, role) {
  return issues.some(issue => !issue.role || issue.role === role);
}

function showLeadIssues(issues) {
  // Keep blocked actions focusable so activation can explain how to proceed.
  donButton.setAttribute('aria-disabled', String(hasBlockingIssue(issues, 'don')));
  adminButton.setAttribute('aria-disabled', String(hasBlockingIssue(issues, 'admin')));
  const warning = document.getElementById('leadWarning');
  const messages = issues.map(({ field, role, message }) => {
    const label = role
      ? (role === 'don' ? 'DON' : 'Administrator') + ' ' + field.split('_')[1]
      : field;
    return label + ' — ' + message.toLowerCase();
  });
  warning.textContent = messages.length ? messages.join('. ') + '. Correct the pasted lead.' : '';
  warning.hidden = !messages.length;
}

function syncControls() {
  app.setAttribute('aria-busy', busy);
  rawInput.disabled = busy || readiness !== 'ready';
  donButton.disabled = adminButton.disabled = rawInput.disabled || Boolean(pending);
  grantButton.hidden = readiness !== 'permission';
  grantButton.disabled = busy;
  overwriteActions.hidden = !pending || rawInput.disabled;
}

function cancelOverwrite(message) {
  pending = null;
  syncControls();
  setStatus(message);
}

rawInput.addEventListener('input', () => {
  if (pending) cancelOverwrite('Lead changed. Choose a fill action to continue.');
  showLeadIssues(parseLead(rawInput.value).issues);
});

async function checkReadiness({ afterGrant, denied } = {}) {
  const [snapshot, permitted] = await Promise.all([
    findFrames(),
    chrome.permissions.contains(frameAccess),
  ]);
  if (!snapshot) {
    readiness = 'wrong-tab';
    setStatus('Open the SNF Wound Care webscraper in the active tab.', 'warning');
    return null;
  }

  if (!permitted) {
    readiness = 'permission';
    setStatus(denied ? 'POWR access was declined. Grant access to continue.' : 'Grant POWR access to continue.', 'warning');
    return null;
  }

  const candidates = snapshot.matches.filter(frame => frame.kind === 'Intended');
  const [candidate] = candidates;
  if (candidates.length === 1 && candidate.direct && candidate.active &&
      !snapshot.matches.some(frame => frame.kind === 'Unrecognized identifiers')) {
    const target = { tabId: snapshot.tabId, documentIds: [candidate.documentId] };
    try {
      const [probe] = await chrome.scripting.executeScript({
        target,
        world: 'ISOLATED',
        func: fillForm,
        args: [parent.origin, powr, intended, fields, null, null],
      });
      if (probe?.documentId === candidate.documentId && probe.result === true) {
        readiness = 'ready';
        return { snapshot, target };
      }
    } catch {
      // The frame can disappear or access can change during the read-only probe.
      if (!await chrome.permissions.contains(frameAccess)) {
        readiness = 'permission';
        setStatus('Grant POWR access to continue.', 'warning');
        return null;
      }
    }
  }

  readiness = 'unavailable';
  setStatus((afterGrant ? 'POWR access granted. ' : '') +
    'Waiting for a single verified POWR form. If it stays unavailable, reload the webscraper.', 'warning');
  return null;
}

function refreshReadiness(options) {
  return runAction(async () => {
    if (await checkReadiness(options)) {
      setStatus(readyStatus, 'ready');
    }
  });
}

async function runFill(record, approval = null) {
  const ready = await checkReadiness();
  if (!ready) return;
  const { snapshot, target } = ready;
  const sameFrames = latest => JSON.stringify(latest) === JSON.stringify(snapshot);
  if ((approval && !sameFrames(approval.snapshot)) || !sameFrames(await findFrames())) {
    setStatus('The active page or POWR iframe changed. Choose a fill action to review the form again.', 'warning');
    return;
  }

  const [documentId] = target.documentIds;
  setStatus('Checking the POWR form. Keep this popup open for field results.');
  let execution;
  try {
    [execution] = await chrome.scripting.executeScript({
      target,
      world: 'ISOLATED',
      func: fillForm,
      args: [parent.origin, powr, intended, fields, record, approval?.values ?? null],
    });
  } catch {
    // Browser errors can include signed frame URLs.
    if (!await chrome.permissions.contains(frameAccess)) readiness = 'permission';
    setStatus('The browser could not return field results. Check POWR access and review the form for partial changes.', 'error');
    return;
  }

  if (execution?.documentId !== documentId || !execution.result) {
    setStatus('The target document could not be verified. Review the form before retrying.', 'error');
    return;
  }

  const outcome = execution.result;
  for (const [label, finding] of outcome.rows ?? []) {
    const row = document.createElement('div');
    row.textContent = label + ': ' + finding;
    results.append(row);
  }

  if (!sameFrames(await findFrames())) {
    setStatus('The active page or POWR iframe changed. Review the form for partial changes.', 'error');
    return;
  }
  if (outcome.overwrite) {
    pending = { snapshot, record, values: outcome.overwrite };
    setStatus('This form already contains mapped values. Overwrite them and clear mapped fields missing from the lead?', 'warning');
    return;
  }
  setStatus(outcome.status, outcome.tone);
}

async function runAction(action) {
  clearTimeout(retry);
  busy = true;
  syncControls();
  results.replaceChildren();
  try {
    await action();
  } catch {
    setStatus('Could not confirm the operation. Check browser access and review the form before retrying.', 'error');
  } finally {
    busy = false;
    if (refreshRequired) pending = null;
    syncControls();
    if (refreshRequired || readiness === 'unavailable') {
      retry = setTimeout(refreshReadiness, refreshRequired ? 0 : 1000);
      refreshRequired = false;
    }
  }
}

function fill(type) {
  if (busy || pending || readiness !== 'ready') return;
  if (!rawInput.value.trim()) {
    setStatus('Paste lead data first', 'warning');
    return;
  }
  const { fields: lead, issues } = parseLead(rawInput.value);
  showLeadIssues(issues);
  if (hasBlockingIssue(issues, type)) {
    setStatus('Correct the pasted lead before filling this role', 'warning');
    return;
  }
  if (!lead.facility) {
    setStatus('Facility is required', 'warning');
    return;
  }
  const name = lead[type + '_name'];
  if (!name) {
    setStatus('Name is required', 'warning');
    return;
  }

  return runAction(() => runFill({
    facility: lead.facility,
    company: true,
    beds: lead.beds,
    count: '1',
    phone: lead.phone,
    address: lead.address,
    corporate: '',
    role: type === 'don' ? 'DON' : 'Administrator',
    name,
    email: lead[type + '_email'],
  }));
}

donButton.addEventListener('click', () => fill('don'));
adminButton.addEventListener('click', () => fill('admin'));
grantButton.addEventListener('click', () => runAction(async () => {
  let granted;
  try {
    // Call request before any await to preserve the browser's user gesture.
    granted = await chrome.permissions.request(frameAccess);
  } catch {
    setStatus('The browser could not request POWR access. Try again or check extension site access.', 'error');
    return;
  }
  if (await checkReadiness({ afterGrant: granted, denied: !granted })) {
    setStatus(readyStatus, 'ready');
  }
}));
chrome.permissions.onRemoved.addListener(({ origins }) => {
  if (!origins?.includes(frameAccess.origins[0])) return;
  pending = null;
  readiness = 'permission';
  syncControls();
  if (busy) refreshRequired = true;
  else refreshReadiness();
});
document.getElementById('confirmOverwrite').addEventListener('click', () => {
  if (!pending || busy || readiness !== 'ready') return;
  const approval = pending;
  pending = null;
  return runAction(() => runFill(approval.record, approval));
});
document.getElementById('cancelOverwrite').addEventListener('click', () => {
  cancelOverwrite('Overwrite cancelled. No fields were changed.');
});

refreshReadiness();
