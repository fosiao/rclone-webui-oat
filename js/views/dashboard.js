/**
 * @brief  Dashboard view — version info, bandwidth control, running jobs.
 * @details Stats and jobs update in-place to avoid DOM flicker. Only active
 *          (non-finished) jobs are shown to reduce noise.
 */

import * as api from "../api.js";
import {
  formatBytes,
  formatSpeed,
  formatDuration,
  showToast,
} from "../util.js";

const POLL_INTERVAL_MS = 5000;

/** @type {number|null} */
let pollTimer = null;

/** @type {Map<string, HTMLElement>} - Cached stat value elements */
const statElements = new Map();

/**
 * Render the dashboard view.
 * @param {HTMLElement} container
 */
export function render(container) {
  const wrapper = document.createElement("div");
  wrapper.className = "container";
  wrapper.style.padding = "var(--space-6)";

  const heading = document.createElement("h2");
  heading.textContent = "Dashboard";
  wrapper.appendChild(heading);

  const grid = document.createElement("div");
  grid.className = "row";

  // Version card
  const versionCol = document.createElement("div");
  versionCol.className = "col-4";
  const versionCard = createCard("Version");
  const versionBody = document.createElement("div");
  versionBody.id = "dash-version";
  versionBody.textContent = "Loading...";
  versionCard.appendChild(versionBody);
  versionCol.appendChild(versionCard);

  // Stats card — create with stable elements for in-place updates
  const statsCol = document.createElement("div");
  statsCol.className = "col-4";
  const statsCard = createCard("Transfer Stats");
  const statsDl = document.createElement("dl");
  const statKeys = [
    ["speed", "Speed"],
    ["transferred", "Transferred"],
    ["errors", "Errors"],
    ["elapsed", "Elapsed"],
    ["checks", "Checks"],
  ];
  for (const [key, label] of statKeys) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    dt.style.fontWeight = "var(--font-semibold)";
    const dd = document.createElement("dd");
    dd.textContent = "-";
    dd.style.marginBottom = "var(--space-2)";
    statsDl.append(dt, dd);
    statElements.set(key, dd);
  }
  statsCard.appendChild(statsDl);
  statsCol.appendChild(statsCard);

  // Bandwidth card
  const bwCol = document.createElement("div");
  bwCol.className = "col-4";
  const bwCard = createCard("Bandwidth Limit");
  const bwBody = document.createElement("div");
  bwBody.id = "dash-bw";
  bwCard.appendChild(bwBody);
  bwCol.appendChild(bwCard);

  grid.append(versionCol, statsCol, bwCol);
  wrapper.appendChild(grid);

  // Jobs section
  const jobsHeading = document.createElement("h3");
  jobsHeading.textContent = "Active Jobs";
  jobsHeading.style.marginTop = "var(--space-6)";
  wrapper.appendChild(jobsHeading);

  const jobsContainer = document.createElement("div");
  jobsContainer.id = "dash-jobs";
  jobsContainer.textContent = "Loading...";
  wrapper.appendChild(jobsContainer);

  container.appendChild(wrapper);

  loadVersion();
  renderBandwidthControl();
  startPolling();

  container._cleanup = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    statElements.clear();
  };
}

function createCard(title) {
  const card = document.createElement("div");
  card.className = "card";
  card.style.padding = "var(--space-4)";

  const h = document.createElement("h5");
  h.textContent = title;
  card.appendChild(h);

  return card;
}

/**
 * Build a definition list from label-value pairs.
 * @param {Array<[string, string]>} items
 * @returns {HTMLDListElement}
 */
function buildDefinitionList(items) {
  const dl = document.createElement("dl");
  for (const [label, value] of items) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    dt.style.fontWeight = "var(--font-semibold)";
    const dd = document.createElement("dd");
    dd.textContent = value || "-";
    dd.style.marginBottom = "var(--space-2)";
    dl.append(dt, dd);
  }
  return dl;
}

async function loadVersion() {
  const el = document.getElementById("dash-version");
  if (!el) return;
  try {
    const v = await api.getVersion();
    el.textContent = "";
    el.appendChild(
      buildDefinitionList([
        ["Version", v.version],
        ["Go", v.goVersion],
        ["OS/Arch", `${v.os}/${v.arch}`],
      ]),
    );
  } catch {
    el.textContent = "Failed to load version";
  }
}

function renderBandwidthControl() {
  const el = document.getElementById("dash-bw");
  if (!el) return;

  const form = document.createElement("form");
  form.className = "form-group";

  const label = document.createElement("label");
  label.setAttribute("for", "bw-rate");
  label.textContent = "Rate (e.g. 1M, 500k, off)";
  form.appendChild(label);

  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.gap = "var(--space-2)";

  const input = document.createElement("input");
  input.type = "text";
  input.id = "bw-rate";
  input.placeholder = "off";
  row.appendChild(input);

  const btn = document.createElement("button");
  btn.type = "submit";
  btn.textContent = "Set";
  row.appendChild(btn);

  form.appendChild(row);

  const status = document.createElement("small");
  status.id = "bw-status";
  form.appendChild(status);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById("bw-status");
    try {
      const result = await api.setBandwidth(input.value || "off");
      if (statusEl) {
        statusEl.textContent = `Current: ${result.rate || "unlimited"}`;
      }
      showToast("Bandwidth updated", "Success", "success");
    } catch (err) {
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    }
  });

  el.appendChild(form);

  api
    .getBandwidth()
    .then((result) => {
      const statusEl = document.getElementById("bw-status");
      if (statusEl) {
        statusEl.textContent = `Current: ${result.rate || "unlimited"}`;
      }
    })
    .catch(() => {});
}

function startPolling() {
  updateStats();
  updateJobs();
  pollTimer = setInterval(() => {
    updateStats();
    updateJobs();
  }, POLL_INTERVAL_MS);
}

/**
 * Update stat values in-place without rebuilding the DOM.
 */
async function updateStats() {
  try {
    const stats = await api.getStats();

    const updates = {
      speed: formatSpeed(stats.speed || 0),
      transferred: `${stats.transfers || 0} files, ${formatBytes(stats.bytes || 0)}`,
      errors: String(stats.errors || 0),
      elapsed: formatDuration(stats.elapsedTime || 0),
      checks: String(stats.checks || 0),
    };

    for (const [key, value] of Object.entries(updates)) {
      const el = statElements.get(key);
      if (el && el.textContent !== value) {
        el.textContent = value;
      }
    }
  } catch {
    // Silently skip on error — will retry next poll
  }
}

/**
 * Update jobs list. Only shows active (non-finished) jobs.
 * Uses job/list and only queries individual status for running jobs.
 */
async function updateJobs() {
  const el = document.getElementById("dash-jobs");
  if (!el) return;

  try {
    const result = await api.listJobs();
    const jobIds = result.jobids || [];

    if (jobIds.length === 0) {
      if (el.textContent !== "No active jobs.") {
        el.textContent = "No active jobs.";
      }
      return;
    }

    // Fetch statuses in parallel, skip failures
    const statuses = await Promise.allSettled(
      jobIds.map((jobid) =>
        api.jobStatus(jobid).then((s) => ({ jobid, ...s })),
      ),
    );

    // Filter to only active (running) jobs
    const activeJobs = statuses
      .filter((r) => r.status === "fulfilled" && !r.value.finished)
      .map((r) => r.value);

    if (activeJobs.length === 0) {
      const finishedCount = statuses.filter(
        (r) => r.status === "fulfilled",
      ).length;
      const msg =
        finishedCount > 0
          ? `No active jobs. ${finishedCount} completed.`
          : "No active jobs.";
      if (el.textContent !== msg) {
        el.textContent = msg;
      }
      return;
    }

    // Build table only when there are active jobs
    el.textContent = "";
    const table = document.createElement("table");

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    for (const h of ["Job ID", "Group", "Progress", "Action"]) {
      const th = document.createElement("th");
      th.textContent = h;
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    for (const job of activeJobs) {
      const tr = document.createElement("tr");

      const tdId = document.createElement("td");
      tdId.textContent = String(job.jobid);
      tr.appendChild(tdId);

      const tdGroup = document.createElement("td");
      tdGroup.textContent = job.group || "-";
      tr.appendChild(tdGroup);

      const tdProgress = document.createElement("td");
      if (job.progress != null) {
        const progress = document.createElement("progress");
        progress.max = 100;
        progress.value = Math.round(job.progress);
        tdProgress.appendChild(progress);
      } else {
        tdProgress.textContent = "Running...";
      }
      tr.appendChild(tdProgress);

      const tdAction = document.createElement("td");
      const stopBtn = document.createElement("button");
      stopBtn.className = "btn-small btn-danger";
      stopBtn.textContent = "Stop";
      stopBtn.addEventListener("click", async () => {
        try {
          await api.stopJob(job.jobid);
          showToast(`Job ${job.jobid} stopped`, "Info", "info");
          updateJobs();
        } catch (err) {
          showToast(err.message, "Error", "danger");
        }
      });
      tdAction.appendChild(stopBtn);
      tr.appendChild(tdAction);

      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    el.appendChild(table);
  } catch {
    // Silently skip — will retry next poll
  }
}
