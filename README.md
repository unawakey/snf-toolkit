# SNF Toolkit

SNF Toolkit is a browser extension for skilled nursing workflows. Its current feature, Autofill, fills the SNF Wound Care webscraper from a pasted lead. Planned additions include facility discovery, lead generation, and healthcare workflow utilities.

## Operator installation on Windows and macOS

You need a compatible Chrome or Brave browser that supports Chromium 106 or later and the complete `extension` folder. No Node.js, npm install, local server, or build step is required.

1. If the folder was delivered in a ZIP file, extract it using File Explorer on Windows or Finder on macOS.
2. In Chrome, enter `chrome://extensions/` in the address bar. In Brave, enter `brave://extensions/`.
3. Turn on **Developer mode**, choose **Load unpacked**, and select the `extension` folder containing `manifest.json`.
4. Open **SNF Toolkit** from the browser's Extensions menu. If you update the files in the same folder, use **Reload** on the extension's card.

[Chrome's unpacked extension guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) ? [Brave Community unpacked installation steps](https://community.brave.app/t/debugging-custom-extension-add-ons/169217)

## Use Autofill

1. Open https://www.snfwoundcare.com/webscraper in the active tab, then open SNF Toolkit. The popup checks the tab, permission, and whether the form has rendered before enabling lead entry.
2. If you see **Grant POWR access**, choose it and approve access to `www.powr.io`. If the browser closes the popup, reopen it on the webscraper tab. If the popup is waiting for the form, give the page time to load. Reload the webscraper and reopen the popup if the form stays unavailable.
3. When the popup says **Ready**, paste one lead and check the facility and contact details against the authorized source. The paste stays in the open popup. Choose **Fill as DON** or **Fill as Admin** to check all ten mapped controls before filling. Correct any ambiguity for that role and try again. Facility and the selected contact name are required. An ordinary missing email is allowed.
4. If the form already contains mapped values, choose **Overwrite and fill** only after confirming it is safe to replace those values. Cancel leaves the form as it was. Missing mapped fields such as email, phone, address, and beds are cleared when a fill succeeds.
5. Keep the popup open until the field results appear. Review the form against the authorized source, make any corrections in the form, and submit manually only when authorized. If the popup reports an incomplete or unconfirmed fill, inspect the form before retrying.

The extension fills the verified POWR component. It sets the company type to SNF Facility, sets the facility count to one, and clears Corporate. The parsed Note has no mapped control in the verified form. A different selected company choice, unexpected form structure, or unusable mapped control can stop the fill. See [native extension UAT](docs/native-autofill-uat.md) for acceptance steps and test commands.

## Developer setup and verification

Install Node.js LTS with npm. From the repository root, run these commands on Windows or macOS.

```sh
npm ci
npx playwright install chromium
npm test
npm run test:browser
```

Node.js runs the parser regression suite with its built-in test runner. Playwright and its Chromium download are development tools for running the extension integration suite against synthetic fixtures. Use synthetic records for testing and obtain separate authorization for live manual acceptance testing.
