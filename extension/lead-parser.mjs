const LABEL = /(?:^|(?<= ))(DON|ADMIN|Facility|Contact +#|Address|Note|# *of +beds):/gi;
const FIELD_KEYS = {
  don: 'don', admin: 'admin', facility: 'facility', 'contact #': 'phone',
  address: 'address', note: 'note', '# of beds': 'beds',
};
const EMAIL = /[\w.+-]+@[\w.-]+\.\w+/g;
const EMAIL_ONLY = new RegExp('^' + EMAIL.source + '$');
const EMAIL_AT_END = new RegExp('(?:^| +)(' + EMAIL.source + ') *$');

function isContact(key) {
  return key === 'don' || key === 'admin';
}

function tokenize(text) {
  const cells = [];
  const cellPattern = / *"((?:[^"]|"")*)" *(?=[\t\r\n]|$)|[^\t\r\n]*/y;
  let start = 0;
  let row = 0;
  let column = 0;
  let separator = '';
  let first = true;

  while (true) {
    cellPattern.lastIndex = start;
    const [raw, quoted] = cellPattern.exec(text);
    const value = quoted === undefined ? raw : quoted.replace(/""/g, '"');
    cells.push({ value, quoted: quoted !== undefined, row, column, separator, first });
    if (value.trim()) first = false;

    const end = start + raw.length;
    if (end === text.length) return cells;
    separator = text.startsWith('\r\n', end) ? '\r\n' : text[end];
    start = end + separator.length;
    if (separator === '\t') {
      column++;
    } else {
      row++;
      column = 0;
      first = true;
    }
  }
}

function emailList(text) {
  const tokens = text.trim().split(/ +/);
  return tokens.every(token => EMAIL_ONLY.test(token)) ? tokens : [];
}

function cellLabels(cell, previous, nearCompactRun) {
  const matches = Array.from(cell.value.matchAll(LABEL), match => ({
    key: FIELD_KEYS[match[1].toLowerCase().replace(/ +/g, ' ').replace(/^#of/, '# of')],
    start: match.index,
    end: match.index + match[0].length,
  }));
  const first = matches[0];
  if (!first) return [];

  const prefix = cell.value.slice(0, first.start).trim();
  if (cell.quoted) {
    const pendingNote = previous.key === 'note' && !previous.parts.some(part => part.text.trim());
    return first.key === 'note' && !prefix && cell.first && !pendingNote && /[\r\n]/.test(cell.value)
      ? [first]
      : [];
  }

  const sameRow = previous.cell?.row === cell.row;
  // Value cells are normally literal. After a split label, leading text can
  // finish its value and then resume a compact run in the same row.
  const resumesValue = prefix && sameRow && (nearCompactRun || matches.length > 1) &&
    !previous.parts.some(part => part.text.trim());
  const contactContinuation = sameRow && isContact(previous.key) && EMAIL_AT_END.test(prefix);
  const contactPrefix = isContact(first.key) && (emailList(prefix).length || contactContinuation);
  if (prefix && !resumesValue && !contactPrefix) return [];

  const labels = [];
  for (const label of matches) {
    const prior = labels.at(-1) ?? (resumesValue ? previous : undefined);
    // Role-looking text in a Note stays literal. Facility labels can follow
    // a Note within a compact run, even if a separator split that run.
    if (prior?.key === 'note' && (isContact(label.key) || !(nearCompactRun || labels.length > 1))) continue;
    labels.push(label);
  }
  return labels;
}

function ownsCell(entry, cell) {
  return cell.row === entry.cell?.row ||
    (entry.key === 'note' && (entry.quotedRow === undefined || cell.row === entry.quotedRow));
}

function readFields(cells) {
  // Each entry holds the gap up to the next label, including any unclaimed cells.
  const entries = [{ key: '', parts: [] }];
  let compactRow = -Infinity;
  for (const cell of cells) {
    let entry = entries.at(-1);
    let start = 0;
    let separator = cell.separator;
    const labels = cellLabels(cell, entry, cell.row - compactRow <= 1);
    if (labels.length > 1) compactRow = cell.row;

    for (const label of labels) {
      const text = cell.value.slice(start, label.start);
      // A prefix in the role's cell on a new row ends an open Note. A
      // standalone email cell can still belong to the Note.
      const startsContactRow = entry.key === 'note' && cell.row !== entry.cell.row &&
        isContact(label.key) && emailList(text).length > 0;
      entry.parts.push({ text, cell, separator, owned: ownsCell(entry, cell) && !startsContactRow });
      entry = { key: label.key, cell, parts: [], emails: new Set(), ambiguous: false };
      entries.push(entry);
      start = label.end;
      separator = '';
    }
    const owned = ownsCell(entry, cell);
    entry.parts.push({ text: cell.value.slice(start), cell, separator, owned });
    // A completed quoted note cannot claim the next row's contact prefix.
    if (owned && cell.quoted && entry.key === 'note') entry.quotedRow = cell.row;
  }
  return entries;
}

function resolveContactEmails(entries) {
  const contacts = new Map();
  for (const entry of entries) {
    if (!isContact(entry.key)) continue;
    const suffixes = entry.parts.flatMap(part =>
      part.owned ? (part.text.match(EMAIL) || []).map(email => ({ email, part })) : []
    );
    contacts.set(entry, { entry, suffixes, prefixes: [] });
    entry.name = fieldText(entry).replace(EMAIL, '').replace(/\s+/g, ' ').trim();
  }

  const boundaries = [];
  const boundaryEmails = new Set();
  for (let index = 1; index < entries.length; index++) {
    const next = contacts.get(entries[index]);
    if (!next) continue;
    const previous = entries[index - 1];
    const parts = previous.parts.filter(part => part.text.trim());
    const tail = parts.at(-1);
    if (!tail) continue;

    if (!tail.owned) {
      next.prefixes.push(...unownedPrefixes(parts, next.entry.cell.row));
    } else if (isContact(previous.key) && tail.cell.row === next.entry.cell.row) {
      const boundary = contactBoundary(contacts.get(previous), next, parts);
      if (!boundary) continue;
      for (const candidate of boundary.candidates) boundaryEmails.add(candidate);
      if (boundary.kind === 'prefix') {
        next.prefixes.push(...boundary.candidates);
      } else {
        boundaries.push(boundary);
      }
    }
  }

  // The boundary candidates stay available while both contacts are evaluated.
  for (const { previous, next, candidates, kind } of boundaries) {
    if (kind !== 'ambiguous' && candidates.length === 1 && previous.suffixes.length === 1) {
      const nextSuffixes = new Set(next.suffixes
        .filter(candidate => !boundaryEmails.has(candidate))
        .map(candidate => candidate.email));
      const hasSameCellPrefix = previous.prefixes.some(({ part }) => part.cell === previous.entry.cell);
      const candidate = candidates[0];
      const hasCompetingSuffix = [...nextSuffixes].some(email => email !== candidate.email);

      if (kind === 'split' && hasSameCellPrefix && !next.prefixes.length && !hasCompetingSuffix) {
        next.prefixes.push(candidate);
        continue;
      }
      if (!previous.prefixes.length && !next.prefixes.length && nextSuffixes.size === 1) {
        continue;
      }
    }
    previous.entry.ambiguous = next.entry.ambiguous = true;
  }

  const prefixes = new Set([...contacts.values()].flatMap(contact => contact.prefixes));
  for (const { entry, suffixes, prefixes: ownPrefixes } of contacts.values()) {
    for (const candidate of [...suffixes.filter(candidate => !prefixes.has(candidate)), ...ownPrefixes]) {
      entry.emails.add(candidate.email);
    }
  }
}

function unownedPrefixes(parts, row) {
  const prefixes = [];
  // A run of adjacent, unowned email cells can introduce the following role.
  for (let index = parts.length - 1; index >= 0; index--) {
    const part = parts[index];
    const emails = emailList(part.text);
    if (part.owned || !emails.length || row - part.cell.row > 1) break;
    for (const email of emails) prefixes.push({ email, part });
    row = part.cell.row;
  }
  return prefixes;
}

function contactBoundary(previous, next, parts) {
  const tail = parts.at(-1);
  const candidates = previous.suffixes.filter(({ part }) => part === tail);
  const terminal = tail.text.match(EMAIL_AT_END);

  if (tail.cell === next.entry.cell) {
    if (!terminal) return;
    const afterName = tail.text.slice(0, terminal.index).trim() || parts.length > 1;
    const kind = candidates.length === 1 && (afterName || previous.entry.cell !== next.entry.cell)
      ? 'prefix'
      : 'ambiguous';
    return { previous, next, candidates, kind };
  }

  const standalone = emailList(tail.text).length > 0;
  if (standalone) {
    const name = parts.slice(0, -1).findLast(part => (
      part.owned && part.cell.row === next.entry.cell.row && part.text.replace(EMAIL, '').trim()
    ));
    // Preserve the flattened layout with empty cells on both sides of the email.
    if (candidates.length === 1 && name &&
        tail.cell.column - name.cell.column > 1 && next.entry.cell.column - tail.cell.column > 1) {
      return { previous, next, candidates, kind: 'prefix' };
    }
  }

  // A quoted value containing both the name and email keeps its own contents.
  if (standalone || (terminal && !tail.cell.quoted)) {
    const kind = !standalone && tail.cell.column + 1 === next.entry.cell.column ? 'split' : 'tab';
    return { previous, next, candidates, kind };
  }
}

function fieldText(entry) {
  return entry.parts.filter(part => part.owned).map(part => part.separator + part.text).join('').trim();
}

function setValue(fields, issues, key, values, ambiguous = false) {
  const distinct = new Set(values.filter(Boolean));
  if (ambiguous || distinct.size > 1) {
    const [role] = key.split('_');
    issues.push({
      field: key,
      role: isContact(role) ? role : null,
      message: key.endsWith('_email') ? 'Ambiguous email' : 'Conflicting values',
    });
  } else if (distinct.size === 1) {
    fields[key] = distinct.values().next().value;
  }
}

export function parseLead(text) {
  const entries = readFields(tokenize(text));
  resolveContactEmails(entries);
  const fields = {
    facility: '', phone: '', address: '', beds: '', note: '',
    don_name: '', don_email: '', admin_name: '', admin_email: '',
  };
  const issues = [];

  for (const key of ['facility', 'phone', 'address', 'beds', 'note']) {
    const values = entries.filter(entry => entry.key === key).map(fieldText);
    setValue(fields, issues, key, key === 'beds' ? values.map(value => value.replace(/\D/g, '')) : values);
  }
  for (const role of ['don', 'admin']) {
    const contacts = entries.filter(entry => entry.key === role);
    setValue(fields, issues, role + '_name', contacts.map(contact => contact.name));
    setValue(fields, issues, role + '_email', contacts.flatMap(contact => [...contact.emails]),
      contacts.some(contact => contact.ambiguous));
  }
  return { fields, issues };
}
