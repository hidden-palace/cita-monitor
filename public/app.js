const stateEls = {
  targetUrl: document.querySelector("#targetUrl"),
  checkerMode: document.querySelector("#checkerMode"),
  intervalText: document.querySelector("#intervalText"),
  runningState: document.querySelector("#runningState"),
  sampleWarning: document.querySelector("#sampleWarning"),
  applicants: document.querySelector("#applicants"),
  logs: document.querySelector("#logs"),
  updatedAt: document.querySelector("#updatedAt"),
  startBtn: document.querySelector("#startBtn"),
  stopBtn: document.querySelector("#stopBtn")
};

stateEls.startBtn.addEventListener("click", () => post("/api/monitor/start"));
stateEls.stopBtn.addEventListener("click", () => post("/api/monitor/stop"));

async function refresh() {
  const state = await fetch("/api/state").then((res) => res.json());
  render(state);
}

function render(state) {
  stateEls.targetUrl.textContent = state.targetUrl;
  stateEls.targetUrl.href = state.targetUrl;
  stateEls.checkerMode.textContent = state.checkerMode;
  stateEls.intervalText.textContent = formatDuration(state.defaultIntervalMs);
  stateEls.runningState.textContent = state.running ? "Running" : "Stopped";
  stateEls.sampleWarning.hidden = !state.usingSampleConfig;
  stateEls.updatedAt.textContent = `Updated ${new Date().toLocaleTimeString()}`;

  stateEls.applicants.innerHTML = state.applicants.map(renderApplicant).join("");
  stateEls.logs.innerHTML = state.logs.length
    ? state.logs.map(renderLog).join("")
    : '<div class="log-line"><span></span><span></span><span>No activity yet.</span></div>';

  for (const item of state.applicants) {
    document.querySelector(`#toggle-${cssEscape(item.id)}`)?.addEventListener("click", () => {
      post(`/api/applicants/${encodeURIComponent(item.id)}/toggle`, { enabled: !item.enabled });
    });
    document.querySelector(`#check-${cssEscape(item.id)}`)?.addEventListener("click", () => {
      post(`/api/applicants/${encodeURIComponent(item.id)}/check-now`);
    });
  }
}

function renderApplicant(item) {
  const statusClass = `status-${item.status}`;
  const next = item.nextCheckAt ? `Next: ${new Date(item.nextCheckAt).toLocaleTimeString()}` : "Next: not scheduled";

  return `
    <article class="applicant-row">
      <div class="person">
        <strong>${escapeHtml(item.name)}</strong>
        <span>${escapeHtml(item.documentNumber || "No document number")}</span>
      </div>
      <div>
        <span class="pill ${statusClass}">${escapeHtml(item.status)}</span>
      </div>
      <div>
        <div class="message">${escapeHtml(item.lastMessage)}</div>
        <div class="meta">Checks: ${item.checks} | Alerts: ${item.openAlerts} | ${next}</div>
      </div>
      <div class="row-actions">
        <button id="check-${escapeAttr(item.id)}">Check now</button>
        <button id="toggle-${escapeAttr(item.id)}">${item.enabled ? "Disable" : "Enable"}</button>
      </div>
    </article>
  `;
}

function renderLog(log) {
  return `
    <div class="log-line">
      <span class="log-time">${new Date(log.at).toLocaleTimeString()}</span>
      <span class="log-person">${escapeHtml(log.applicantId)}</span>
      <span>${escapeHtml(log.message)}</span>
    </div>
  `;
}

async function post(url, body = {}) {
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  await refresh();
}

function formatDuration(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll(" ", "_");
}

function cssEscape(value) {
  if (window.CSS?.escape) return CSS.escape(value);
  return String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}

refresh();
setInterval(refresh, 2000);
