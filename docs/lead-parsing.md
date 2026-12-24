# Lead parsing specification

The Autofill feature in SNF Toolkit accepts one labeled lead with facility details and up to two contacts, a Director of Nursing (DON) and an Administrator. The 28 original regression fixtures and their expected field values are compatibility requirements.

## Supported input and tokenization

- Accept compact single-line text, including the popup placeholder and compact regression samples, newline-separated labeled text, and tab-separated spreadsheet cells across one or more rows.
- Accept mixed compact and spreadsheet input where field boundaries are clear. An isolated tab or newline must leave the compact fields recognizable.
- Outside quoted cells, tabs separate cells and CRLF, LF, or CR separate rows. Preserve empty cells and blank rows while reading the structure.
- Treat quoted spreadsheet cells as single units. Decode doubled double quotes and preserve embedded tabs and line breaks.

```text
jane@example.com DON:Jane Smith john@example.com ADMIN:John Doe Facility:Sample Home
```

## Labels and field ownership

| Input label | Parsed fields |
| --- | --- |
| `Facility:` | `facility` |
| `Contact #:` | `phone` |
| `Address:` | `address` |
| `# of beds:` | `beds` |
| `Note:` | `note` |
| `DON:` | `don_name`, `don_email` |
| `ADMIN:` | `admin_name`, `admin_email` |

Match labels case-insensitively. Accept optional whitespace after the colon and flexible spacing within multiword labels within the same cell. Compact labels can appear within a line. Structured labels normally begin a row or cell.

A label owns its inline value and subsequent value cells in the same row until another recognized field begins. Preserve label-like text inside owned values. A blank field stays blank when the next row starts a new field. Keep the existing contact-name whitespace normalization and digits-only bed count. All parsed fields are strings.

### Notes

- Preserve supported note continuations, including an email-only line that belongs to an open note. On a new row, an unquoted email that shares a cell with its following contact label is a compact contact prefix.
- Treat a quoted value after `Note:` as literal, including a value beginning with `ADMIN:` or another recognized label.
- A standalone quoted multiline cell beginning with `Note:` can introduce its own field on a new row, including after a blank Facility row. Preserve the form where the label and value share the quoted cell.
- Browser textarea values use LF for line breaks. The parser preserves the embedded line breaks and tabs it receives. The verified POWR form has no mapped Note control.

## Contact email ownership

Determine field ownership first. Collect email occurrences and examine both contacts around a boundary before assigning an address. Each occurrence can supply one role. Facility, Contact #, Address, and Note retain the emails they own. Label-recognition metadata, the placement of an unrelated shared field, and global email order supply no ownership evidence.

- **Compact prefixes.** A single email can introduce a role in the same cell at the start of that cell or after the preceding contact's name. An unclaimed standalone email cell or adjacent email row can also introduce a role. A tab can split an established compact prefix run after the first contact's name and the next address. The first contact's own same-cell prefix supplies evidence for the run when the contacts have no competing addresses.
- **Structured suffixes.** An email in a contact's text or in a trailing value cell belongs to that contact when the boundary is clear, such as when the next role starts on a new row. For two contacts on the same row, one suffix per contact confirms the paired layout when there is no conflicting prefix evidence.
- **Flattened clipboard.** Preserve the double-tab layout with an empty cell on each side of the standalone email between the name and the following role. A single empty cell supplies insufficient evidence.
- **Unresolved boundaries.** A lone email between contacts on a tabbed row can be either a suffix or a prefix. Competing addresses can also make both roles ambiguous. Leave the affected email fields blank and report each affected role. A conflict confined to one role leaves the other role's confirmed address intact. This includes competing standalone email rows or distinct addresses in a clear prefix and a suffix. A role with no email candidate has an ordinary missing email.

The tabbed regression `DON:Jane Smith jane@example.test\tADMIN:John Doe\nFacility:Sample Home` now requires both email fields to be blank and an ambiguity issue for each role. The prior expectation assigned the address to DON. The tab leaves the same ownership question whether `Facility:` appears before or after the contacts or on its own row.

## Missing and conflicting information

Preserve known contact names and emails independently. Leave ordinary missing values blank. An ordinary missing email produces no ambiguity issue and is permitted during fill when the existing required-field checks pass.

Return a parsing issue for conflicting information, including conflicting repeated labels. Keep ambiguous emails unresolved. A repeated label with conflicting values must be visible to the operator.

The popup shows a concise warning and blocks the affected role until the operator corrects the paste. An unaffected role can still fill when its required fields are present.

Retain the operational review of facility details and each contact's role, name, and email against the authorized source, and review the filled form before submission.

## Known limits

Accept one labeled lead at a time. Additional unusual continuation formats require an explicit specification. When field or email ownership cannot be determined from the supported structure, the operator must resolve the ambiguity.

## Shared parser design

Export pure `parseLead(text)` from `extension/lead-parser.mjs`. Tokenize the input, determine field ownership, then resolve contact emails. Return the existing parsed fields and a concise list of parsing issues. The unpacked extension and the parser tests import the same ES module directly.

The parser returns `{ fields, issues }`. Issues identify a field such as `don_email` and carry its contact role when applicable. An issue for a shared facility field applies to both roles.

## Confirmed review regressions

| Input | Required result |
| --- | --- |
| `Note:\r\n"ops@example.com"\tADMIN:\tJohn Doe` | Note is `ops@example.com`. Administrator name is John Doe and the email is blank. |
| `DON: Jane Smith jane@example.com\nADMIN: John Doe john@example.com` | Each name and email stays with its own role. |
| `jane@example.com DON:Jane Smith john@example.com ADMIN:John Doe\tFacility:Sample Home` | Both contacts and the facility survive the tab. |
| `Facility:\t\r\n"Note: Line one\r\nLine two"\r\n# of beds:\t100` | Facility stays blank. Note is `Line one\r\nLine two`, and beds is `100`. |

## Verification

- Run `npm test` for the parser regression suite. The tests import the module directly and compare complete parsed records.
- Run `npm run test:browser` to exercise a disposable unpacked copy of the extension against offline synthetic fixtures. Keep the live form out of automated verification. See [native extension UAT](native-autofill-uat.md) for the manual procedure.
