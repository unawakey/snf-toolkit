import { parseLead } from './lead-parser.mjs';

const SERVER_URL = "http://localhost:3747";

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

function showLeadIssues(issues) {
  const warning = document.getElementById("leadWarning");
  const messages = issues.map(({ field, role, message }) => {
    const label = role
      ? (role === "don" ? "DON" : "Administrator") + " " + field.split("_")[1]
      : field;
    return label + " — " + message.toLowerCase();
  });
  warning.textContent = messages.length ? messages.join(". ") + ". Correct the pasted lead." : "";
  warning.hidden = !messages.length;
}

const rawInput = document.getElementById("rawInput");
rawInput.addEventListener("input", () => showLeadIssues(parseLead(rawInput.value).issues));

async function sendFill(type) {
  const raw = rawInput.value;
  if (!raw.trim()) {
    setStatus("Paste lead data first");
    return;
  }
  const { fields: f, issues } = parseLead(raw);
  showLeadIssues(issues);
  if (issues.some(issue => !issue.role || issue.role === type)) {
    setStatus("Correct the pasted lead before filling this role");
    return;
  }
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
