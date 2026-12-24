// Chrome serializes this function into the isolated world of the chosen document.
export async function fillForm(parentOrigin, powr, intended, fields, record, approvedValues) {
  function verifiedDocument() {
    const url = new URL(location.href);
    return url.origin === powr.origin && url.pathname === powr.path &&
      location.ancestorOrigins.length === 1 && location.ancestorOrigins[0] === parentOrigin &&
      Object.entries(intended).every(([key, expected]) => {
        const identifiers = url.searchParams.getAll(key);
        return identifiers.length === 1 && identifiers[0] === expected;
      });
  }

  function availability(control) {
    if (control.id === 'hiddenSubmitButton' || control.closest('[hidden], [aria-hidden="true"]') ||
        control.getClientRects().length === 0 || getComputedStyle(control).visibility !== 'visible' ||
        control.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) {
      return 'hidden or not rendered';
    }
    // Older supported browsers lack checkVisibility or its opacity check.
    for (let node = control; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.opacity === '0' || style.contentVisibility === 'hidden') return 'hidden or not rendered';
    }
    if (control.matches(':disabled') || control.closest('[inert], [aria-disabled="true"]')) return 'disabled';
    if (control.readOnly || control.closest('[aria-readonly="true"]')) return 'read-only';
    return '';
  }

  function roleOptions(control) {
    const options = [...control.options];
    const roles = Object.fromEntries(['DON', 'Administrator'].map(role => {
      const matches = options.filter(option => option.label.toLowerCase().includes(role.toLowerCase()));
      const option = matches.length === 1 ? matches[0] : null;
      return [role, option && option.value !== '' && !option.matches(':disabled') ? option : null];
    }));
    return roles.DON && roles.Administrator && roles.DON !== roles.Administrator ? roles : null;
  }

  function locate([key, label, name, tag, types, choice]) {
    const named = [...document.querySelectorAll(`[name="${name}"]`)];
    const peers = choice ? named.filter(control => control.localName === tag &&
      types.includes(control.type) && control.value !== choice) : [];
    const candidates = named.filter(control => !peers.includes(control));
    const item = { key, label, control: candidates[0], issue: '' };
    const control = item.control;
    if (candidates.length !== 1) item.issue = candidates.length ? 'duplicate control' : 'missing control';
    else if (control.localName !== tag || !types.includes(control.type)) item.issue = 'unexpected control type';
    else if (peers.some(peer => peer.checked)) item.issue = 'another company choice is selected';
    else item.issue = availability(control);
    if (item.issue) return item;

    if (key === 'role') {
      const roles = roleOptions(control);
      if (!roles) {
        item.issue = 'expected one enabled option for each role';
        return item;
      }

      const selected = control.options[control.selectedIndex];
      const options = [...control.options];
      const defaultOption = options.filter(option => option.defaultSelected).at(-1) ??
        options.find(option => !option.matches(':disabled'));
      item.current = Object.keys(roles).find(role => roles[role] === selected);
      item.selected = selected;
      item.blankOrDefault = !selected || selected.value === '' || selected === defaultOption;
      item.desired = roles[record.role];
    } else {
      item.current = choice ? control.checked : control.value;
      item.blankOrDefault = choice ? !item.current || control.defaultChecked : item.current === '';
    }
    return item;
  }

  function sameState(before, now) {
    return before.control === now.control && before.current === now.current &&
      before.selected === now.selected && before.desired === now.desired;
  }

  function verify() {
    if (!verifiedDocument()) return fields.map(() => 'document changed');
    const current = fields.map(locate);
    const differentOwners = new Set(current.filter(item => !item.issue).map(item => item.control.form)).size > 1;
    return current.map(item => item.issue || (differentOwners ? 'controls have different form owners' :
      item.current === record[item.key] ? '' : 'read-back mismatch'));
  }

  if (!verifiedDocument()) return null;
  // A readiness probe checks that the form has rendered without reading its values.
  // Full control and value checks still run for each fill.
  if (record === null) {
    const [, , name, tag] = fields[0];
    return [...document.querySelectorAll(`${tag}[name="${name}"]`)]
      .some(control => control.getClientRects().length > 0);
  }

  const original = fields.map(locate);
  const owners = new Set(original.filter(item => !item.issue).map(item => item.control.form));
  if (original.some(item => item.issue) || owners.size > 1) {
    return {
      status: 'Preflight failed. No fields were changed.',
      tone: 'error',
      rows: original.map(item => [item.label, item.issue ||
        (owners.size > 1 ? 'expected controls have different form owners' : 'skipped')]),
    };
  }

  // Return existing values only to the open popup for comparison after consent.
  // They are kept in memory and omitted from the field report.
  const values = original.map(item => item.key === 'role'
    ? [item.selected?.index, item.selected?.value, item.selected?.label]
    : item.current);
  // Scripting arguments use JSON. Use nulls for a select with no selection.
  const snapshot = JSON.stringify(values);
  if (approvedValues !== null && approvedValues !== snapshot) {
    return {
      status: 'Form values changed before confirmation. Choose a fill action to review the form again.',
      tone: 'warning',
    };
  }
  if (approvedValues === null && original.some(item => !item.blankOrDefault)) {
    return { overwrite: snapshot };
  }

  const attempts = [];
  const [formOwner] = owners;
  let stopped = false;
  for (const [index, spec] of fields.entries()) {
    if (stopped) {
      attempts.push('skipped after earlier change or failure');
      continue;
    }

    if (!verifiedDocument()) {
      attempts.push('document changed during fill');
      stopped = true;
      continue;
    }
    const pending = fields.slice(index).map(locate);
    const drift = pending.findIndex((item, offset) =>
      item.issue || !sameState(original[index + offset], item) || item.control.form !== formOwner
    );
    if (drift !== -1) {
      attempts.push(...pending.map((item, offset) => offset === drift
        ? item.issue || 'control or value changed during fill'
        : 'skipped after control or value change'));
      break;
    }

    const [live] = pending;
    if (live.current === record[live.key]) {
      attempts.push('already correct');
      continue;
    }

    const { control, key } = live;
    try {
      if (key === 'role') control.selectedIndex = live.desired.index;
      else if (key === 'company') control.checked = record.company;
      else control.value = record[key];
      control.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      const afterInput = verifiedDocument() ? locate(spec) : null;
      if (afterInput?.control !== control || afterInput.issue || control.form !== formOwner) {
        attempts.push(afterInput?.issue || 'control became unavailable after input');
        stopped = true;
        continue;
      }
      control.dispatchEvent(new Event('change', { bubbles: true }));
      attempts.push('written');
    } catch {
      attempts.push('write or event failed');
      stopped = true;
    }
  }

  // Sample after queued event handlers and rerenders have had time to run.
  await new Promise(resolve => setTimeout(resolve, 500));
  const first = verify();
  await new Promise(resolve => setTimeout(resolve, 1000));
  const second = verify();

  const confirmed = attempts.map((attempt, index) =>
    (attempt === 'written' || attempt === 'already correct') && !first[index] && !second[index]
  );
  const verifiedCount = confirmed.filter(Boolean).length;
  return {
    tone: verifiedCount === fields.length ? 'ready' : 'error',
    status: verifiedCount === fields.length
      ? 'Fill verified. Review the form before submitting manually.'
      : `Fill incomplete. ${verifiedCount} of ${fields.length} fields verified. Review the form.`,
    rows: original.map(({ key, label }, index) => {
      const attempt = attempts[index];
      const finding = second[index] || (first[index] ? 'first check: ' + first[index] : '');
      const verified = record[key] === '' ? 'blank verified' : 'verified';
      return [label, confirmed[index] ? attempt + ', ' + verified :
        attempt + (finding ? ' / ' + finding : ' / value matched at both checks')];
    }),
  };
}
