# AGENTS.md

## Current project behavior

- The Manifest V3 extension is the standard SNF Autofill workflow. On the SNF Wound Care webscraper tab, the operator pastes a lead and chooses **Fill as DON** or **Fill as Admin**. Load the `extension` folder unpacked in Chrome or Brave. Normal operation uses browser APIs and requires no local server, Node.js, or Playwright.
- The popup checks the active browser tab, discovers the verified POWR iframe by its direct parent and component identifiers, and targets its browser document ID. It uses temporary `activeTab` access, `webNavigation`, and `scripting`. On open, the popup checks POWR access and form readiness before enabling the paste field and fill buttons. The operator grants the separate `www.powr.io` origin using the popup button, and choosing a fill role remains a separate action.
- Native fill validates the ten mapped controls before writing, asks for confirmation when mapped values already exist, and rechecks the document and values before a confirmed overwrite. Missing mapped text fields are cleared. The popup reports per-field outcomes from two delayed read-backs. The operator can manually edit the filled form. The extension has no submission path.
- The extension and legacy web UI import the same pure `parseLead(text)` from `extension/lead-parser.mjs`. The parser resolves ownership before assigning emails, reports ambiguities, and permits ordinary missing emails. The popup blocks the affected role until the operator corrects the paste. See `docs/lead-parsing.md`.
- The Express server and web UI remain as legacy components. `server.js` listens on port 3747, serves `public/index.html` and `GET /lead-parser.mjs`, and handles `POST /fill`, `POST /inspect`, and `POST /reset`. Those real handlers can navigate to the live site using Playwright. The legacy UI supports editable parsed values and has its existing auto-submit toggle off by default.

## Setup and development verification

- `README.md` describes extension installation and operation, along with separate legacy setup. `docs/native-autofill-uat.md` gives manual acceptance steps. `SETUP.bat` installs the existing Node dependencies and Playwright Chromium for the legacy app and browser tests. `START.bat` and `npm start` start only the legacy app.
- Run `npm test` for the shared parser. Run `node --test lead-parsing.browser.test.js native-fill.browser.test.mjs` for offline Chromium tests. Legacy web requests are mocked. Native tests run a disposable copy of the extension against synthetic cross-origin fixtures and model browser-action access and the optional grant. Verify both contact roles, ambiguity blocking, missing fields, overwrite confirmation, frame and control checks, and partial read-back results as applicable.
- Keep the live form out of automated tests. Review the diff and use synthetic test data for authorized manual verification. Run live UAT only with separate authorization and leave synthetic records unsubmitted.

## Development policies

- Keep changes small, focused, and reversible. Preserve existing behavior unless explicitly requested otherwise. Reuse existing code where appropriate and avoid unnecessary dependencies, abstractions, or architecture changes.
- Require a human to verify the facility details and each contact's role, name, and email against the authorized source before operational use. Review the parsed values and the filled form before submission.
- Use synthetic records for development and testing. Keep confidential client data, credentials, and real spreadsheet records out of code, fixtures, Git, logs, screenshots, and shared reports.
- Keep legacy auto-submit off during development and testing. Do not implement automated submission in the extension. Do not submit live external forms, manually or automatically, without explicit authorization.
- Use focused task branches and open pull requests into `main`. Do not create branches or perform Git write operations, including commits, pushes, and merges, without explicit authorization. Report what changed, what was verified, the results, and any assumptions or limitations, including checks that were skipped.
