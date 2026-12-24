const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const facilityLines = [
  'Facility: Sample Nursing Home',
  'Contact #: 555-0100',
  'Address: 123 Sample Street',
  'Note: Info verified',
  '# of beds: 100',
];
const expectedFacility = {
  facility: 'Sample Nursing Home',
  phone: '555-0100',
  address: '123 Sample Street',
  note: 'Info verified',
  beds: '100',
};

const donName = 'DON: Jane Smith';
const adminName = 'ADMIN: John Doe';
const don = ['jane@example.com', donName];
const admin = ['john@example.com', adminName];
const expectedDon = { don_name: 'Jane Smith', don_email: 'jane@example.com' };
const expectedAdmin = { admin_name: 'John Doe', admin_email: 'john@example.com' };
const expectedBoth = { ...expectedDon, ...expectedAdmin };

function lead(contactLines) {
  return [...contactLines, ...facilityLines].join('\n');
}

function spreadsheetClipboard(contactLines) {
  return [...contactLines, ...facilityLines]
    .map((line) => '\t' + line.replace(': ', ':\t') + '\t\t')
    .join('\r\n');
}

const both = lead([...don, ...admin]);
const cases = [
  ['with both contacts and spaces after colons', both, expectedBoth],
  ['without whitespace after any colon', both.replace(/: /g, ':'), expectedBoth],
  ['with only an Administrator', lead(admin), expectedAdmin],
  ['with only a DON', lead(don), expectedDon],
  ['with a missing DON email', lead([donName, ...admin]), { ...expectedBoth, don_email: '' }],
  ['with a missing Administrator email', lead([...don, adminName]), { ...expectedBoth, admin_email: '' }],
  ['with both emails missing', lead([donName, adminName]), { ...expectedBoth, don_email: '', admin_email: '' }],
  ['with Administrator before DON', lead([...admin, ...don]), expectedBoth],
  ['with CRLF, tabs, and empty cells', spreadsheetClipboard([...don, ...admin]), expectedBoth],
  ['with only an Administrator and empty spreadsheet cells', spreadsheetClipboard(['', ...admin]), expectedAdmin],
  ['with all values on one tab-separated row', both.replace(/\n/g, '\t\t'), expectedBoth],
  ['with label-like text inside the note', both.replace('Info verified', 'Ask for admin: backup contact'), {
    ...expectedBoth,
    note: 'Ask for admin: backup contact',
  }],
  ['in the single-line format advertised by both UIs', both.replace(/\n/g, ' '), expectedBoth],
  ['in the extension single-line format with a missing DON email', lead([donName, ...admin]).replace(/\n/g, ' '), {
    ...expectedBoth,
    don_email: '',
  }],
  ['with an email that belongs to the preceding note cell', 'Facility:\tSample Home\r\nNote:\tops@example.com\r\nADMIN:\tJohn Doe', {
    facility: 'Sample Home', phone: '', address: '', note: 'ops@example.com', beds: '', admin_name: 'John Doe',
  }],
  ['with a trailing email in the DON row before an Administrator row', 'DON:\tJane Smith\tjane@example.com\r\nADMIN:\tJohn Doe', {
    ...expectedDon, facility: '', phone: '', address: '', note: '', beds: '', admin_name: 'John Doe',
  }],
  ['with an ambiguous email between two roles on the same row', 'DON:\tJane Smith\tjane@example.com\tADMIN:\tJohn Doe', {
    facility: '', phone: '', address: '', note: '', beds: '', don_name: 'Jane Smith', admin_name: 'John Doe',
  }],
  ['with an email as the next-line value of an empty note label', 'Note:\r\nops@example.com\r\nADMIN:\tJohn Doe', {
    facility: '', phone: '', address: '', note: 'ops@example.com', beds: '', admin_name: 'John Doe',
  }],
  ['with competing inline emails before the Administrator', 'DON:Jane Smith jane@example.com ops@example.com ADMIN:John Doe', {
    facility: '', phone: '', address: '', note: '', beds: '', don_name: 'Jane Smith', admin_name: 'John Doe',
  }],
  ['with multiple standalone email rows before a role', 'jane@example.com\r\nops@example.com\r\nDON:\tJane Smith', {
    facility: '', phone: '', address: '', note: '', beds: '', don_name: 'Jane Smith',
  }],
  ['with competing prefix and trailing emails for one role', 'jane@example.com\tDON:\tJane Smith\tother@example.com', {
    facility: '', phone: '', address: '', note: '', beds: '', don_name: 'Jane Smith',
  }],
  ['with a quoted multiline note containing a label, tab, and escaped quotes', 'Note:\t"Line one\r\nADMIN: verify\t""next week"""\r\n# of beds:\t100', {
    facility: '', phone: '', address: '', note: 'Line one\r\nADMIN: verify\t"next week"', beds: '100',
  }],
  ['with an unquoted multiline note', both.replace('Info verified', 'Line one\r\nLine two'), {
    ...expectedBoth,
    note: 'Line one\r\nLine two',
  }],
  ['with an empty facility followed by a bed label with extra spacing', 'Facility:\r\n#  of beds: 100', {
    facility: '', phone: '', address: '', note: '', beds: '100',
  }],
  ['with the compact single-line lead from the review', 'jane@example.com DON:Jane Smith john@example.com ADMIN:John Doe Facility:Sample Home', {
    ...expectedBoth, facility: 'Sample Home', phone: '', address: '', note: '', beds: '',
  }],
  ['with the quoted multiline note from the review', 'Note:\t"Line one\r\nADMIN: verify next week"\r\n# of beds:\t100', {
    facility: '', phone: '', address: '', note: 'Line one\r\nADMIN: verify next week', beds: '100',
  }],
  ['with the note label and multiline value in one quoted spreadsheet cell', 'Facility:\tSample Home\r\n"Note: Line one\r\nADMIN: verify\t""next week"""\r\n# of beds:\t100', {
    facility: 'Sample Home', phone: '', address: '', note: 'Line one\r\nADMIN: verify\t"next week"', beds: '100',
  }],
  ['with a quoted note value that starts with a role label', 'Note:\t"ADMIN: verify\r\nDON: call\tbefore noon"\r\n# of beds:\t100', {
    facility: '', phone: '', address: '', note: 'ADMIN: verify\r\nDON: call\tbefore noon', beds: '100',
  }],
];

function expectedFields(fields) {
  return {
    ...expectedFacility,
    don_name: '',
    don_email: '',
    admin_name: '',
    admin_email: '',
    ...fields,
  };
}

function readPlaceholder(filename) {
  const html = readFileSync(path.join(__dirname, filename), 'utf8');
  const textarea = html.match(/<textarea\b[^>]*\bid="rawInput"[^>]*\bplaceholder="([^"]*)"/);
  assert.ok(textarea, `Lead placeholder missing from ${filename}`);
  return textarea[1];
}

// Preserve the compact layout from the retired web interface with reserved example addresses.
const compactNoteSample = 'don@example.test DON:Jane Doe admin@example.test ADMIN:John Smith ' +
  'Facility:Name Contact #:555-000-0000 Address:123 Main St, City, ST 00000 Note:Info verified # of beds:100';
const popupPlaceholder = readPlaceholder('extension/popup.html');
assert.match(compactNoteSample, / Facility:/);
const placeholderFields = {
  facility: 'Name',
  phone: '555-000-0000',
  address: '123 Main St, City, ST 00000',
  beds: '100',
  don_name: 'Jane Doe',
  admin_name: 'John Smith',
  admin_email: 'admin@example.test',
};
const compactNoteFields = {
  ...placeholderFields,
  note: 'Info verified',
  don_email: 'don@example.test',
};

const specificationCases = [
  ['with the quoted note email before an Administrator cell', 'Note:\r\n"ops@example.com"\tADMIN:\tJohn Doe', {
    facility: '', phone: '', address: '', note: 'ops@example.com', beds: '', admin_name: 'John Doe',
  }],
  ['with emails inside the two role rows', 'DON: Jane Smith jane@example.com\nADMIN: John Doe john@example.com', {
    ...expectedBoth, facility: '', phone: '', address: '', note: '', beds: '',
  }],
  ['with one tab in the representative compact lead', 'jane@example.com DON:Jane Smith john@example.com ADMIN:John Doe\tFacility:Sample Home', {
    ...expectedBoth, facility: 'Sample Home', phone: '', address: '', note: '', beds: '',
  }],
  ['with an empty Facility row before a standalone quoted Note', 'Facility:\t\r\n"Note: Line one\r\nLine two"\r\n# of beds:\t100', {
    facility: '', phone: '', address: '', note: 'Line one\r\nLine two', beds: '100',
  }],
  ['from the compact note sample with a tab before Facility', compactNoteSample.replace(' Facility:', '\tFacility:'), compactNoteFields],
  ['from the compact note sample with a newline before Facility', compactNoteSample.replace(' Facility:', '\nFacility:'), compactNoteFields],
  ['with a compact role embedded after a tabbed name cell', 'jane@example.com DON:Jane\tSmith john@example.com ADMIN:John Doe Facility:Sample Home', {
    ...expectedBoth, facility: 'Sample Home', phone: '', address: '', note: '', beds: '',
  }],
  ['with the facility preceding contacts in a compact lead', 'Facility:Sample Home DON:Jane Smith john@example.com ADMIN:John Doe', {
    ...expectedAdmin, don_name: 'Jane Smith', facility: 'Sample Home', phone: '', address: '', note: '', beds: '',
  }],
  ['from the compact note sample', compactNoteSample, compactNoteFields],
  ['from the literal extension placeholder', popupPlaceholder, { ...placeholderFields, note: '' }],
  ['with flexible label spacing, CR row breaks, and a blank row', 'Facility:Sample Home\r\rContact   #: 555-0100\r#   of   beds: 100 beds\rDON: Jane   Smith', {
    facility: 'Sample Home', phone: '555-0100', address: '', note: '', beds: '100', don_name: 'Jane Smith',
  }],
  ['with an email-only continuation of an open note', 'Note: Line one\r\nops@example.com\r\nADMIN:\tJohn Doe', {
    facility: '', phone: '', address: '', note: 'Line one\r\nops@example.com', beds: '', admin_name: 'John Doe',
  }],
];

const boundaryFields = {
  facility: 'Sample Home', phone: '', address: '', note: '', beds: '',
  don_name: 'Jane Smith', admin_name: 'John Doe',
};
const tabbedContacts = 'DON:Jane Smith jane@example.test\tADMIN:John Doe';
const boundaryRoles = ['admin', 'don'];

const ambiguityCases = [
  {
    description: 'a lone email before a tabbed Administrator label',
    raw: 'DON:Jane Doe admin@example.test\tADMIN:John Smith Facility:Name',
    fields: { facility: 'Name', phone: '', address: '', note: '', beds: '',
      don_name: 'Jane Doe', admin_name: 'John Smith' },
    roles: ['admin', 'don'],
  },
  {
    description: 'a lone email before a tabbed DON label in reversed role order',
    raw: 'ADMIN:John Smith don@example.test\tDON:Jane Doe Facility:Name',
    fields: { ...boundaryFields, facility: 'Name', don_name: 'Jane Doe', admin_name: 'John Smith' },
    roles: boundaryRoles,
  },
  ...[
    ['Facility on the next row', tabbedContacts + '\nFacility:Sample Home'],
    ['Facility after the second role', tabbedContacts + ' Facility:Sample Home'],
    ['Facility before the first role', 'Facility:Sample Home ' + tabbedContacts],
  ].map(([description, raw]) => ({
    description: 'the same lone boundary email with ' + description,
    raw, fields: boundaryFields, roles: boundaryRoles,
  })),
  {
    description: 'competing emails in two cells across a contact boundary',
    raw: 'DON:Jane Smith jane@example.test\tother@example.test\tADMIN:John Doe john@example.test\nFacility:Sample Home',
    fields: boundaryFields,
    roles: boundaryRoles,
  },
  {
    description: 'a split compact prefix competing with a suffix on the next contact',
    raw: 'jane@example.test DON:Jane Smith other@example.test\tADMIN:John Doe john@example.test\nFacility:Sample Home',
    fields: boundaryFields,
    roles: boundaryRoles,
  },
  {
    description: 'a same-cell prefix competing with a suffix while the other role has a confirmed email',
    raw: tabbedContacts.replace('ADMIN:', 'other@example.test ADMIN:') + ' john@example.test\nFacility:Sample Home',
    fields: { ...boundaryFields, don_email: 'jane@example.test' },
    roles: ['admin'],
  },
  {
    description: 'competing compact emails before a tab-separated Administrator label',
    raw: 'jane@example.test DON:Jane Smith first@example.test second@example.test\tADMIN:John Doe Facility:Sample Home',
    fields: { facility: 'Sample Home', phone: '', address: '', note: '', beds: '',
      don_name: 'Jane Smith', admin_name: 'John Doe' },
    roles: ['admin', 'don'],
  },
  {
    description: 'an email list in a standalone cell between roles',
    raw: lead(['DON:\tJane Smith\tfirst@example.test second@example.test\tADMIN:\tJohn Doe']),
    fields: { don_name: 'Jane Smith', admin_name: 'John Doe' },
    roles: ['admin', 'don'],
  },
  {
    description: 'missing emails for both roles',
    raw: lead([donName, adminName]),
    fields: { don_name: 'Jane Smith', admin_name: 'John Doe' },
    roles: [],
  },
  {
    description: 'a missing DON email with an unambiguous Administrator email',
    raw: lead([donName, ...admin]),
    fields: { don_name: 'Jane Smith', ...expectedAdmin },
    roles: [],
  },
  {
    description: 'a missing Administrator email with an unambiguous DON email',
    raw: lead([...don, adminName]),
    fields: { ...expectedDon, admin_name: 'John Doe' },
    roles: [],
  },
  {
    description: 'a note-owned email and a missing Administrator email',
    raw: 'Facility:\tSample Home\r\nNote:\tops@example.com\r\nADMIN:\tJohn Doe',
    fields: { facility: 'Sample Home', phone: '', address: '', note: 'ops@example.com', beds: '', admin_name: 'John Doe' },
    roles: [],
  },
  {
    description: 'conflicting DON emails with an unambiguous Administrator email',
    raw: lead(['jane@example.com\tDON:\tJane Smith\tother@example.com', ...admin]),
    fields: { don_name: 'Jane Smith', ...expectedAdmin },
    roles: ['don'],
  },
  {
    description: 'conflicting Administrator emails with an unambiguous DON email',
    raw: lead(['john@example.com\tADMIN:\tJohn Doe\tother@example.com', ...don]),
    fields: { ...expectedDon, admin_name: 'John Doe' },
    roles: ['admin'],
  },
  {
    description: 'an email with two possible owners on a tab-separated row',
    raw: lead(['DON:\tJane Smith\tjane@example.com\tADMIN:\tJohn Doe']),
    fields: { don_name: 'Jane Smith', admin_name: 'John Doe' },
    roles: ['admin', 'don'],
  },
  {
    description: 'a known DON email with an ordinary missing DON name',
    raw: lead(['jane@example.com', 'DON:', ...admin]),
    fields: { don_email: 'jane@example.com', ...expectedAdmin },
    roles: [],
  },
  {
    description: 'one empty cell before an email with two possible owners',
    raw: lead(['DON:\tJane Smith\t\tjane@example.com\tADMIN:\tJohn Doe']),
    fields: { don_name: 'Jane Smith', admin_name: 'John Doe' },
    roles: ['admin', 'don'],
  },
  {
    description: 'competing standalone email rows for one role',
    raw: lead(['jane@example.com', 'other@example.com', donName]),
    fields: { don_name: 'Jane Smith' },
    roles: ['don'],
  },
  {
    description: 'conflicting repeated DON labels with the same name',
    raw: lead(['DON:\tJane Smith\tjane@example.com', 'DON:\tJane Smith\tother@example.com', ...admin]),
    fields: { don_name: 'Jane Smith', ...expectedAdmin },
    roles: ['don'],
  },
];

const releaseRegressions = [
  ['assigns paired suffixes across a tab with Facility before the first role',
    'Facility:Sample Home ' + tabbedContacts + ' john@example.test',
    { ...boundaryFields, don_email: 'jane@example.test', admin_email: 'john@example.test' }],
  ['assigns paired suffixes in reversed role order',
    'Facility:Sample Home ADMIN:John Doe john@example.test\tDON:Jane Smith jane@example.test',
    { ...boundaryFields, don_email: 'jane@example.test', admin_email: 'john@example.test' }],
  ['assigns paired suffixes across a tab with Facility after the second role',
    tabbedContacts + ' john@example.test Facility:Sample Home',
    { ...boundaryFields, don_email: 'jane@example.test', admin_email: 'john@example.test' }],
  ['assigns paired suffixes in trailing spreadsheet cells',
    'DON:\tJane Smith\tjane@example.test\tADMIN:\tJohn Doe\tjohn@example.test\nFacility:Sample Home',
    { ...boundaryFields, don_email: 'jane@example.test', admin_email: 'john@example.test' }],
  ['keeps a compact Administrator prefix after an open Note',
    'Note: Verified\njohn@example.test ADMIN:John Doe\nFacility:Sample Home',
    { facility: 'Sample Home', phone: '', address: '', beds: '', note: 'Verified',
      admin_name: 'John Doe', admin_email: 'john@example.test' }],
  ['keeps both compact prefixes when a tab precedes the Administrator label',
    'jane@example.test DON:Jane Smith john@example.test\tADMIN:John Doe Facility:Sample Home',
    { facility: 'Sample Home', phone: '', address: '', beds: '', note: '',
      don_name: 'Jane Smith', don_email: 'jane@example.test', admin_name: 'John Doe', admin_email: 'john@example.test' }],
  ['B1 completed quoted note followed by a compact Administrator prefix',
    'Note:\t"Line one\nLine two"\njohn@example.com ADMIN:John Doe\nFacility:Sample Home',
    { facility: 'Sample Home', phone: '', address: '', beds: '', note: 'Line one\nLine two', ...expectedAdmin }],
  ['B2 tab after ADMIN in the literal extension placeholder',
    popupPlaceholder.replace('ADMIN:', 'ADMIN:\t'), { ...placeholderFields, note: '' }],
  ['B2 short mixed contact and facility run',
    'DON:\tJane Smith Facility:Sample Home Contact #:555 # of beds:100',
    { facility: 'Sample Home', phone: '555', address: '', beds: '100', note: '', don_name: 'Jane Smith' }],
  ...[['tab', '\t'], ['LF', '\n']].map(([name, separator]) => [
    'B3 ' + name + ' before Note in the compact sample',
    compactNoteSample.replace(' Note:', separator + 'Note:'), compactNoteFields,
  ]),
];

function placeholderVariations(name, placeholder, fields, hasNote) {
  const cases = [];
  const labels = ['DON:', 'ADMIN:', 'Facility:', 'Contact #:', 'Address:', ...(hasNote ? ['Note:'] : []), '# of beds:'];
  const separators = [['two spaces', '  '], ['tab', '\t'], ['LF', '\n'], ['CRLF', '\r\n']];

  // Keep the Administrator email and its role together when moving the boundary.
  // Splitting those tokens across arbitrary cells could change their ownership.
  const fieldStarts = ['admin@example.test ADMIN:', ...labels.slice(2)];
  for (const fieldStart of fieldStarts) {
    const boundary = ' ' + fieldStart;
    assert.ok(placeholder.includes(boundary));
    for (const [kind, separator] of separators) {
      cases.push([name + ' ' + kind + ' before ' + fieldStart, placeholder.replace(boundary, separator + fieldStart), fields]);
    }
  }
  // A tab after the colon keeps that value on the same row. An unquoted
  // value on a new row could instead start a different field or continuation.
  for (const label of labels) {
    assert.ok(placeholder.includes(label));
    for (const [kind, separator] of [['space', ' '], ...separators.slice(0, 2)]) {
      cases.push([name + ' ' + kind + ' after ' + label, placeholder.replace(label, label + separator), fields]);
    }
  }
  return cases;
}

function quotedNoteVariations() {
  const note = 'Line one\nLine two';
  const cases = [];
  for (const [role, email, name, fields] of [
    ['DON', 'jane@example.com', 'Jane Smith', expectedDon],
    ['ADMIN', 'john@example.com', 'John Doe', expectedAdmin],
  ]) {
    for (const [valueKind, valueSeparator] of [['tab', '\t'], ['LF', '\n'], ['CRLF', '\r\n']]) {
      for (const [rowKind, rowSeparator] of [['LF', '\n'], ['CRLF', '\r\n']]) {
        for (const [prefixKind, prefixSeparator] of [['space', ' '], ['tab', '\t']]) {
          const raw = 'Note:' + valueSeparator + '"' + note + '"' + rowSeparator +
            email + prefixSeparator + role + ':' + name + rowSeparator + 'Facility:Sample Home';
          cases.push([
            role + ' after a closed note with ' + valueKind + ' before the quote, ' + rowKind +
              ' before the contact row, and ' + prefixKind + ' between email and role',
            raw,
            { facility: 'Sample Home', phone: '', address: '', beds: '', note, ...fields },
          ]);
        }
      }
    }
  }
  return cases;
}

const separatorVariations = [
  ...[['LF', '\n'], ['CRLF', '\r\n'], ['CR', '\r']].flatMap(([kind, row]) => [
    ['keeps the Administrator prefix after a Note continuation with ' + kind,
      ['Note: Verified', 'ops@example.test', 'john@example.test  ADMIN:John Doe', 'Facility:Sample Home'].join(row),
      { facility: 'Sample Home', phone: '', address: '', beds: '', note: 'Verified' + row + 'ops@example.test',
        admin_name: 'John Doe', admin_email: 'john@example.test' }],
    ['keeps the DON prefix after a Note with ' + kind,
      ['Note: Verified', 'jane@example.test DON:Jane Smith', 'Facility:Sample Home'].join(row),
      { facility: 'Sample Home', phone: '', address: '', beds: '', note: 'Verified',
        don_name: 'Jane Smith', don_email: 'jane@example.test' }],
  ]),
  ['keeps a Note continuation in its own cell ahead of a tabbed role',
    'Note: Verified\nops@example.test\tDON:\tJane Smith\nFacility:Sample Home',
    { facility: 'Sample Home', phone: '', address: '', beds: '', note: 'Verified\nops@example.test',
      don_name: 'Jane Smith' }],
  ...[['inline', 'DON:Jane Smith Facility:Sample Home'], ['tabbed', 'DON:\tJane Smith\tFacility:Sample Home']]
    .map(([kind, suffix]) => [
      'keeps both compact prefixes with a tab before the ' + kind + ' DON label',
      'john@example.test ADMIN:John Doe jane@example.test\t' + suffix,
      { facility: 'Sample Home', phone: '', address: '', beds: '', note: '',
        admin_name: 'John Doe', admin_email: 'john@example.test', don_name: 'Jane Smith', don_email: 'jane@example.test' },
    ]),
  ...placeholderVariations('compact note sample', compactNoteSample, compactNoteFields, true),
  ...placeholderVariations('extension', popupPlaceholder, { ...placeholderFields, note: '' }, false),
  ...quotedNoteVariations(),
];

test('shared parseLead contract', async (t) => {
  const { parseLead } = await import('./extension/lead-parser.mjs');

  for (const [description, raw, expected] of [...cases, ...specificationCases]) {
    await t.test(`preserves fields ${description}`, () => {
      assert.deepStrictEqual(parseLead(raw).fields, expectedFields(expected));
    });
  }

  for (const { description, raw, fields, roles } of ambiguityCases) {
    await t.test(`reports the affected email fields for ${description}`, () => {
      const parsed = parseLead(raw);
      assert.deepStrictEqual(parsed.fields, expectedFields(fields));
      const affectedFields = [...new Set(parsed.issues.map(({ field }) => field))].sort();
      assert.deepStrictEqual(affectedFields, roles.map(role => `${role}_email`).sort());
      assert.deepStrictEqual([...new Set(parsed.issues.map(issue => issue.role))].sort(), [...roles].sort());
    });
  }
  for (const [description, raw, fields] of releaseRegressions) {
    await t.test(description, () => {
      assert.deepStrictEqual(parseLead(raw), { fields: expectedFields(fields), issues: [] });
    });
  }

  await t.test('equivalent separators and quoted note boundaries', async (t) => {
    for (const [description, raw, fields] of separatorVariations) {
      await t.test(description, () => {
        assert.deepStrictEqual(parseLead(raw), { fields: expectedFields(fields), issues: [] });
      });
    }
  });

});
