# SNF Autofill

Automatically fills the SNF Wound Care webscraper form from raw lead data.

---

## First Time Setup (do this once)

1. Install **Node.js** from https://nodejs.org (LTS version)
2. Double-click **SETUP.bat** — wait for it to finish
3. Done!

---

## How to Use (every time)

1. Double-click **START.bat** — a black window opens (keep it open)
2. Open your browser and go to: **http://localhost:3747**
3. Paste the raw lead row → click **Parse Data**
4. Review the parsed fields, fix anything if needed
5. Click **Fill as DON** → a browser window opens with the form filled
6. Review and click Submit in that browser window
7. Click **↺ Reset** in the app to reload the form
8. Click **Fill as Admin** → review and submit again

---

## Tips

- The black START.bat window must stay open while you work
- Use the **↺ Reset** button between DON and Admin submissions
- The **Auto-submit toggle** is off by default for safety
- If a field doesn't fill correctly, use the 🔍 Debug button and send a screenshot

---

## Troubleshooting

**"Could not reach the local server"** → START.bat is not running, open it first

**Form doesn't fill** → Click 🔍 Debug button and screenshot the output
