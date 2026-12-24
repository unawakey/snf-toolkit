# AGENTS.md

## Current project behavior

- SNF Toolkit is a Manifest V3 extension whose current feature is Autofill. On the SNF Wound Care webscraper tab, the operator pastes a lead and chooses **Fill as DON** or **Fill as Admin**. Operators load the self-contained extension folder unpacked in compatible Chrome or Brave on Windows or macOS. The browser runs all operational code directly from that folder.
- The popup checks the active browser tab, discovers the verified POWR iframe by its direct parent and component identifiers, and targets its browser document ID. It uses temporary `activeTab` access, `webNavigation`, and `scripting`. On open, the popup checks POWR access and form readiness before enabling the paste field and fill buttons. The operator grants the separate `www.powr.io` origin using the popup button, and choosing a fill role remains a separate action.
- Native fill validates the ten mapped controls before writing, asks for confirmation when mapped values already exist, and rechecks the document and values before a confirmed overwrite. Missing mapped text fields are cleared. The popup reports per-field outcomes from two delayed read-backs. The operator can manually edit the filled form. The extension has no submission path.
- The extension and parser tests use the same pure `parseLead(text)` from `extension/lead-parser.mjs`. The parser resolves ownership before assigning emails, reports ambiguities, and permits ordinary missing emails. The popup blocks the affected role until the operator corrects the paste. See `docs/lead-parsing.md`.

## Setup and development verification

- See [README.md](README.md) for operator installation and developer setup, and [native extension UAT](docs/native-autofill-uat.md) for manual acceptance steps.
- Developers use Node.js for the parser suite and Playwright Chromium for offline extension integration. Run `npm test` and `npm run test:browser` from the repository root. The browser suite loads a disposable copy of the extension against synthetic cross-origin fixtures and models browser-action access and the optional grant. Verify both contact roles, ambiguity blocking, missing fields, overwrite confirmation, frame and control checks, and partial read-back results as applicable.
- Keep the live form out of automated tests. Review the diff and use synthetic test data for authorized manual verification. Run live UAT only with separate authorization and leave synthetic records unsubmitted.

## Development policies

- Keep changes small, focused, and reversible. Preserve existing behavior unless explicitly requested otherwise. Reuse existing code where appropriate and avoid unnecessary dependencies, abstractions, or architecture changes.
- Require a human to verify the facility details and each contact's role, name, and email against the authorized source before operational use. Review the parsed values and the filled form before submission.
- Use synthetic records for development and testing. Keep confidential client data, credentials, and real spreadsheet records out of code, fixtures, Git, logs, screenshots, and shared reports.
- Do not implement automated submission in the extension. Do not submit live external forms, manually or automatically, without explicit authorization.
- Use focused task branches and open pull requests into `main`. Do not create branches or perform Git write operations, including commits, pushes, and merges, without explicit authorization. Report what changed, what was verified, the results, and any assumptions or limitations, including checks that were skipped.
