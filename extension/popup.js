const FORM_URL = "https://www.snfwoundcare.com/webscraper";
const SERVER_URL = "http://localhost:3747";

function extract(text, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped + "\\s*([\\s\\S]*?)(?=\\s*(?:DON:|ADMIN:|Facility:|Contact #:|Address:|Note:|#\\s*of beds:|$))", "i");
  const m = text.match(pattern);
  return m ? m[1].trim() : "";
}

function extractEmails(text) {
  return [...text.matchAll(/[\w.+-]+@[\w.-]+\.\w+/g)].map(m => m[0]);
}

function cleanPersonName(value) {
  return String(value || "")
    .replace(/[\w.+-]+@[\w.-]+\.\w+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRaw(raw) {
  const emails = extractEmails(raw);
  return {
    facility: extract(raw, "Facility:"),
    phone: extract(raw, "Contact #:"),
    address: extract(raw, "Address:"),
    beds: extract(raw, "# of beds:").replace(/\D/g, ""),
    note: extract(raw, "Note:"),
    don_name: cleanPersonName(extract(raw, "DON:")),
    don_email: emails[0] || "",
    admin_name: cleanPersonName(extract(raw, "ADMIN:")),
    admin_email: emails[1] || ""
  };
}

function log(msg) {
  const out = document.getElementById("log");
  const line = document.createElement("div");
  const ts = new Date().toLocaleTimeString();
  line.textContent = `[${ts}] ${msg}`;
  out.appendChild(line);
  out.scrollTop = out.scrollHeight;
}

function setStatus(msg) {
  document.getElementById("status").textContent = msg;
}

async function sendFill(type) {
  const raw = document.getElementById("rawInput").value.trim();
  if (!raw) {
    setStatus("Paste lead data first");
    return;
  }
  const f = parseRaw(raw);
  if (!f.facility) {
    setStatus("Facility is required");
    return;
  }
  const name = type === "don" ? f.don_name : f.admin_name;
  const email = type === "don" ? f.don_email : f.admin_email;
  if (!name) {
    setStatus("Name is required");
    return;
  }

  const payload = {
    facility: f.facility,
    phone: f.phone,
    address: f.address,
    beds: f.beds,
    note: f.note,
    poc_role: type === "don" ? "DON" : "Administrator",
    poc_name: name,
    poc_email: email,
    autoSubmit: false
  };

  setStatus("Sending fill request...");
  log(`Sending ${type.toUpperCase()} payload`);
  try {
    const res = await fetch(`${SERVER_URL}/fill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      setStatus("Fill completed");
      log("Fill ok");
    } else {
      setStatus(`Error: ${data.error}`);
      log(`Fill error: ${data.error}`);
    }
  } catch (e) {
    setStatus("Local server not reachable");
    log("Server not reachable");
  }
}

document.getElementById("btnDon").addEventListener("click", () => sendFill("don"));
document.getElementById("btnAdmin").addEventListener("click", () => sendFill("admin"));
