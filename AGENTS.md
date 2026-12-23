# AGENTS.md

## Current project behavior

- SNF Autofill takes pasted lead text and fills the SNF Wound Care webscraper form for a Director of Nursing (DON) or Administrator.
- `server.js` is the Express entry point on port 3747. It serves `public/index.html` and handles `POST /fill`, `POST /inspect`, and `POST /reset`. Playwright drives the external POWR form iframe in a visible browser, preferring Brave on Windows when found and otherwise using Chromium.
- `public/index.html` parses pasted leads, lets the operator edit parsed fields, and provides fill, reset, and debug controls. Auto-submit starts off. `extension/manifest.json` defines the Manifest V3 extension, whose popup logic in `extension/popup.js` parses leads separately and sends fill requests to `http://localhost:3747` with auto-submit off. Check both parsers when changing shared parsing behavior.

## Existing setup and development verification

- `README.txt` documents Windows setup with Node.js LTS. `SETUP.bat` runs `npm install` and `npx playwright install chromium`. `START.bat` runs `node server.js`, also the command behind `npm start`. The web UI is at `http://localhost:3747`.
- There is no configured automated test suite or test script. Review the diff and manually verify affected behavior with synthetic leads in the relevant UI when execution is in scope. For parser or payload changes, check DON and Administrator mappings and missing fields. Use a local stub or mocked requests for fill and submission checks. The real `/fill`, `/inspect`, and `/reset` handlers can navigate to the live site.

## Development policies

- Keep changes small, focused, and reversible. Preserve existing behavior unless explicitly requested otherwise. Reuse existing code where appropriate and avoid unnecessary dependencies, abstractions, or architecture changes.
- Require a human to verify the facility details and each contact's role, name, and email against the authorized source before operational use. The current parsers assign emails by appearance order, a known limitation that future implementations may address. Review the parsed values and the filled form before submission.
- Use synthetic records for development and testing. Keep confidential client data, credentials, and real spreadsheet records out of code, fixtures, Git, logs, screenshots, and shared reports.
- Keep auto-submit off during development and testing. Do not submit live external forms, manually or automatically, without explicit authorization.
- Use focused task branches and open pull requests into `main`. Do not create branches or perform Git write operations, including commits, pushes, and merges, without explicit authorization. Report what changed, what was verified, the results, and any assumptions or limitations, including checks that were skipped.
