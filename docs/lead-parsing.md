# Lead parsing specification

SNF Autofill accepts one labeled lead with facility details and up to two contacts, a Director of Nursing (DON) and an Administrator. Both interfaces use the same parsing rules. The 28 original regression fixtures and their expected field values are compatibility requirements.

## Supported input and tokenization

- Accept compact single-line text, including both literal UI placeholders, newline-separated labeled text, and tab-separated spreadsheet cells across one or more rows.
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

- Preserve supported note continuations, including an email-only line that belongs to an open note.
- Treat a quoted value after `Note:` as literal, including a value beginning with `ADMIN:` or another recognized label.
- A standalone quoted multiline cell beginning with `Note:` can introduce its own field on a new row, including after a blank Facility row. Preserve the form where the label and value share the quoted cell.
- Keep embedded note line breaks and tabs through the legacy web textarea and fill payload. Browser textarea values use LF for line breaks. The parser preserves the embedded line breaks it receives. The native extension has no verified POWR control for Note.

## Contact email ownership

Determine field ownership before resolving email assignments. A clear association can come from an email immediately preceding its role in an established compact or spreadsheet arrangement, an email in the role's own text, a trailing email cell on the role's row, or an unclaimed standalone email cell or row immediately before the role.

- Each occurrence can supply at most one role. An email owned by Facility, Contact #, Address, or Note remains in that field.
- Preserve the compact prefix convention and the existing flattened spreadsheet fixture with double-tab separators. An empty cell alone does not establish an association. Use the surrounding contact and field boundaries.
- An email between two contacts on a row can belong to either role when the structure gives no clear owner. Distinct prefix and trailing emails for one role, or multiple competing standalone email rows, can also leave an association unresolved.
- Leave ambiguous emails blank and report the affected role or field. Preserve unrelated fields and the confirmed information for the other role. Global email order supplies no ownership evidence.

An email in role text, for example `DON: Jane Smith jane@example.com`, supplies both fields when the ownership is clear.

## Missing and conflicting information

Preserve known contact names and emails independently. Leave ordinary missing values blank. An ordinary missing email produces no ambiguity issue and is permitted during fill when the existing required-field checks pass.

Return a parsing issue for conflicting information, including conflicting repeated labels. Keep ambiguous emails unresolved. A repeated label with conflicting values must be visible to the operator.

| Interface | Behavior |
| --- | --- |
| Extension | Show a concise warning and block the affected role until the operator corrects the paste. An unaffected role can still fill when its required fields are present. |
| Web | Show a concise warning beside the affected fields. Let the operator resolve the ambiguity in the editable fields before filling the affected role. Keep unresolved ambiguity visible. |

Use the existing interfaces for these warnings and corrections. Retain the operational review of facility details and each contact's role, name, and email against the authorized source, and review the filled form before submission.

## Known limits

Accept one labeled lead at a time. Additional unusual continuation formats require an explicit specification. When field or email ownership cannot be determined from the supported structure, the operator must resolve the ambiguity.

## Shared parser design

Export pure `parseLead(text)` from `extension/lead-parser.mjs`. Tokenize the input, determine field ownership, then resolve contact emails. Return the existing parsed fields and a concise list of parsing issues. Both interfaces use native ES module imports. The unpacked extension imports the module directly, and Express serves that same file through a dedicated route for the web import. Use one implementation without a bundler, new dependencies, or a separate parsing API.

The parser returns `{ fields, issues }`. Issues identify a field such as `don_email` and carry its contact role when applicable. An issue for a shared facility field applies to both roles.

## Confirmed review regressions

| Input | Required result |
| --- | --- |
| `Note:\r\n"ops@example.com"\tADMIN:\tJohn Doe` | Note is `ops@example.com`. Administrator name is John Doe and the email is blank. |
| `DON: Jane Smith jane@example.com\nADMIN: John Doe john@example.com` | Each name and email stays with its own role. |
| `jane@example.com DON:Jane Smith john@example.com ADMIN:John Doe\tFacility:Sample Home` | Both contacts and the facility survive the tab. Test the same edit on the actual web placeholder too. |
| `Facility:\t\r\n"Note: Line one\r\nLine two"\r\n# of beds:\t100` | Facility stays blank. Note is `Line one\r\nLine two`, and beds is `100`. |

## Verification

- Run `npm test` or `node --test lead-parsing.test.js`. The tests import the shared module directly without starting the server or a browser. Field assertions compare complete records.
- Run `node --test lead-parsing.browser.test.js` for offline legacy web checks using synthetic leads and mocked `POST /fill` requests. Verify the role, name, email, note, and auto-submit fields in the payload, including corrections in the editable fields.
- Run `node --test native-fill.browser.test.mjs` to exercise the installed extension copy against local synthetic fixtures. Check both roles, ordinary missing emails, ambiguity blocking, unaffected-role fill, and correction by repasting. See [native extension UAT](native-autofill-uat.md) for the manual procedure.
- The legacy web test checks that the served parser module matches the shared file. Keep the legacy auto-submit toggle off and use only synthetic records. Keep the live form out of automated verification.
