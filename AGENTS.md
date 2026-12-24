# AGENTS.md

## Current project behavior

- SNF Autofill takes pasted lead text and fills the SNF Wound Care webscraper form for a Director of Nursing (DON) or Administrator.
- `server.js` is the Express entry point on port 3747. It serves `public/index.html` and the shared parser at `GET /lead-parser.mjs`, and handles `POST /fill`, `POST /inspect`, and `POST /reset`. Playwright drives the external POWR form iframe in a visible browser, preferring Brave on Windows when found and otherwise using Chromium.
- The web interface and Manifest V3 popup import the same pure `parseLead(text)` function from `extension/lead-parser.mjs` using native modules. The parser determines field ownership before assigning contact emails, and returns issues for conflicting or unclear ownership. It does not assign emails by appearance order. Ordinary missing emails are permitted. See `docs/lead-parsing.md` for the supported formats and ownership rules.
- `public/index.html` lets the operator edit parsed fields, resolve parsing issues, and use fill, reset, and debug controls. Auto-submit starts off. `extension/popup.js` blocks an affected role until the pasted input is corrected and sends fill requests to `http://localhost:3747` with auto-submit off.

## Existing setup and development verification

- `README.txt` documents Windows setup with Node.js LTS. `SETUP.bat` runs `npm install` and `npx playwright install chromium`. `START.bat` runs `node server.js`, also the command behind `npm start`. The web UI is at `http://localhost:3747`.
- Run `npm test` (or `node --test lead-parsing.test.js`) for direct shared-parser regressions. Run `node --test lead-parsing.browser.test.js` for offline Chromium scenarios in both interfaces using the existing Playwright setup and mocked fill requests. Review the diff and manually verify affected behavior with synthetic leads in the relevant UI when execution is in scope. For parser or payload changes, check DON and Administrator mappings and missing fields. Use a local stub or mocked requests for fill and submission checks. The real `/fill`, `/inspect`, and `/reset` handlers can navigate to the live site.

## Development policies

- Keep changes small, focused, and reversible. Preserve existing behavior unless explicitly requested otherwise. Reuse existing code where appropriate and avoid unnecessary dependencies, abstractions, or architecture changes.
- Require a human to verify the facility details and each contact's role, name, and email against the authorized source before operational use. Review the parsed values and the filled form before submission.
- Use synthetic records for development and testing. Keep confidential client data, credentials, and real spreadsheet records out of code, fixtures, Git, logs, screenshots, and shared reports.
- Keep auto-submit off during development and testing. Do not submit live external forms, manually or automatically, without explicit authorization.
- Use focused task branches and open pull requests into `main`. Do not create branches or perform Git write operations, including commits, pushes, and merges, without explicit authorization. Report what changed, what was verified, the results, and any assumptions or limitations, including checks that were skipped.
