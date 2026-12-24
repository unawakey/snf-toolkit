# Native extension acceptance test

Run the offline suites first from the repository root with the existing development dependencies and Playwright Chromium installed.

```powershell
npm test
node --test lead-parsing.browser.test.js native-fill.browser.test.mjs
```

The native suite loads a disposable unpacked copy and intercepts requests for reserved `.test` origins. It uses the production parser, popup, frame discovery, and injected fill. The isolated browser profile models action-tab and optional iframe grants. Test the real permission prompt, POWR behavior after focus changes, and the ordinary browser popup in the manual steps below.

## Prepare the browser

1. Obtain authorization to fill synthetic data on the live webscraper. Leave all test data unsubmitted. Use a fresh test tab and a browser profile without live lead data in the form. Keep the legacy server stopped.
2. Load or reload the project's `extension` folder as described in `README.md`. Open `https://www.snfwoundcare.com/webscraper` and wait for the form.
3. Open **SNF Autofill** on an unrelated tab first. Expect the webscraper tab instruction and disabled lead and fill controls. Open it on the webscraper tab after a fresh installation or after removing POWR site access. Expect **Grant POWR access** before lead entry.
4. Decline the browser prompt once. Confirm the lead and fill controls stay disabled, and the grant button remains available on the webscraper tab. If the prompt dismisses the popup, reopen it there. Grant access on the next attempt. If the form is still loading, confirm the popup waits with lead entry disabled. Once it says **Ready**, confirm there is no change to the form.
5. Paste the synthetic lead below. Close and reopen the popup before filling. Confirm the paste is empty and the permission and form are checked again. Repaste and choose **Fill as DON**. To check revocation, remove POWR access in the browser's extension settings, or remove and reload the unpacked extension if the browser provides no per-site revoke control. Reopen the popup and confirm the grant requirement returns. Restore access before continuing.

```text
Facility: SNF Synthetic Test Home
Contact #: 2025550107
Address: 100 Synthetic Test Way, Testville, CA 00000
# of beds: 42
DON: Dana Synthetic dana@example.test
ADMIN: Alex Synthetic alex@example.test
```

## Verify the form and overwrite behavior

1. Keep the popup open through the read-back. Expect **Fill verified** and ten field results. Check the facility name, phone, address, 42 beds, **SNF Facility**, one facility, blank Corporate, and the DON role, name, and email. Look for changes in any other visible form. Click into Email, then Contact Name, then outside the form, and switch away from the tab and back. Check that the verified values persist.
2. Reopen the popup, repaste the same lead, and choose **Fill as Admin**. Expect explicit overwrite confirmation. Choose **Cancel** and confirm the DON record is still displayed. Repeat and choose **Overwrite and fill**. Verify the Administrator role, name, and email and all shared facility fields.
3. On the same form, paste `DON: Dana Synthetic` and `Facility: SNF Synthetic Test Home` on separate lines. Choose **Fill as DON**, then **Overwrite and fill**. Confirm that email, phone, address, and beds are blank and that Dana is still the DON. If the widget reports required blanks, record what the browser shows and leave the form unsubmitted.
4. Edit Contact Name manually using a pointer to change focus. Reopen and close the popup without choosing a fill action. Verify the edit remains. Try another fill and cancel at the overwrite prompt. Verify the edited field and the other mapped values remain.
5. Paste the lead below. Choose **Fill as DON** and verify the conflicting email is flagged for DON and the form stays as it was. **Fill as Admin** should still reach overwrite confirmation. Cancel it. Replace the paste with the two-contact lead above and confirm the warning clears.

```text
Facility: SNF Synthetic Test Home
DON: Dana Synthetic dana@example.test other@example.test
ADMIN: Alex Synthetic alex@example.test
```

6. In a separate tab outside the webscraper, open the extension and try the synthetic lead. Expect the popup to direct you to the webscraper tab.
7. Record the browser and extension versions, status messages, and field labels for any mismatch. Avoid including actual contact values, raw URLs with signed parameters, or screenshots with live data. Close the test tab when finished.

## Interpret field results

- Preflight failures leave the form untouched and identify the missing, incompatible, hidden, or unwritable control when applicable. A different selected company choice blocks the run because changing it could affect another control.
- A partial fill can leave changes in the form. Review every field. The popup labels individual writes, skipped fields, and mismatches, with no automatic retry or rollback.
- Read-back samples the rendered values about 0.5 and 1.5 seconds after the writes. The focus and tab checks above cover later widget behavior in the browser. The parsed Note has no mapped control.
