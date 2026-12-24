# SNF Autofill

Fill the SNF Wound Care webscraper from a pasted lead using the browser extension.

## Install the extension

1. Open chrome://extensions/ in Chrome or brave://extensions/ in Brave.
2. Turn on Developer mode, choose Load unpacked, and select this project's extension folder.
3. If the extension is already installed from that folder, use Reload on its extensions-page card instead. Open SNF Autofill from the browser's Extensions menu.

The extension runs in the browser. You can leave the local server stopped.

## Use the extension

1. Open https://www.snfwoundcare.com/webscraper in the active tab, then open SNF Autofill. The popup checks the tab, permission, and form before enabling lead entry.
2. If you see **Grant POWR access**, choose it and approve access to `www.powr.io`. If the browser closes the popup, reopen it on the webscraper tab. If the popup is waiting for the form, give the page time to load. Reload the webscraper and reopen the popup if the form stays unavailable.
3. When the popup says **Ready**, paste one lead and check the facility and contact details against the authorized source. The paste stays in the open popup. Choose **Fill as DON** or **Fill as Admin** to start a fill. Correct any ambiguity for that role and try again. Facility and the selected contact name are required. An ordinary missing email is allowed.
4. If the form already contains mapped values, choose **Overwrite and fill** only after confirming it is safe to replace those values. Cancel leaves the form as it was. Missing mapped fields such as email, phone, address, and beds are cleared when a fill succeeds.
5. Keep the popup open until the field results appear. Review the form against the authorized source, make any corrections in the form, and submit manually only when authorized. If the popup reports an incomplete or unconfirmed fill, inspect the form before retrying.

The extension fills the verified POWR component. It sets the company type to SNF Facility, sets the facility count to one, and clears Corporate. The parsed Note has no mapped control in the verified form. A different selected company choice, unexpected form structure, or unusable mapped control can stop the fill. See docs/native-autofill-uat.md for acceptance steps and test commands.

## Legacy local web app

The Express and Playwright workflow remains available. Install Node.js LTS, run SETUP.bat, then run START.bat or npm start and visit http://localhost:3747. Keep the server window open while using the legacy app. Paste one lead, choose Parse Data, review the editable fields, and use the fill and reset controls. Keep the legacy Auto-submit toggle off during testing.
