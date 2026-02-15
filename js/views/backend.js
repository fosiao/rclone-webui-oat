/**
 * @brief  Backend view — version info, memory stats, options.
 */

import * as api from "../api.js";
import { formatBytes } from "../util.js";

/** @type {number|null} */
let refreshTimer = null;

/**
 * Render the backend view.
 * @param {HTMLElement} container
 */
export function render(container) {
  const wrapper = document.createElement("div");
  wrapper.className = "container";
  wrapper.style.padding = "var(--space-6)";

  const heading = document.createElement("h2");
  heading.textContent = "Backend Info";
  wrapper.appendChild(heading);

  const grid = document.createElement("div");
  grid.className = "row";

  // Version
  const vCol = document.createElement("div");
  vCol.className = "col-6";
  const vCard = document.createElement("div");
  vCard.className = "card";
  vCard.style.padding = "var(--space-4)";
  const vTitle = document.createElement("h4");
  vTitle.textContent = "Version";
  vCard.appendChild(vTitle);
  const vBody = document.createElement("div");
  vBody.id = "backend-version";
  vBody.textContent = "Loading...";
  vCard.appendChild(vBody);
  vCol.appendChild(vCard);

  // Memory stats
  const mCol = document.createElement("div");
  mCol.className = "col-6";
  const mCard = document.createElement("div");
  mCard.className = "card";
  mCard.style.padding = "var(--space-4)";
  const mHeader = document.createElement("div");
  mHeader.style.display = "flex";
  mHeader.style.justifyContent = "space-between";
  mHeader.style.alignItems = "center";
  const mTitle = document.createElement("h4");
  mTitle.textContent = "Memory Stats";
  mHeader.appendChild(mTitle);

  const autoLabel = document.createElement("label");
  autoLabel.style.display = "flex";
  autoLabel.style.alignItems = "center";
  autoLabel.style.gap = "var(--space-2)";
  autoLabel.style.fontSize = "var(--text-7)";
  const autoCheck = document.createElement("input");
  autoCheck.type = "checkbox";
  autoCheck.id = "mem-auto-refresh";
  autoLabel.appendChild(autoCheck);
  autoLabel.appendChild(document.createTextNode("Auto-refresh"));
  mHeader.appendChild(autoLabel);

  mCard.appendChild(mHeader);
  const mBody = document.createElement("div");
  mBody.id = "backend-mem";
  mBody.textContent = "Loading...";
  mCard.appendChild(mBody);
  mCol.appendChild(mCard);

  grid.append(vCol, mCol);
  wrapper.appendChild(grid);

  container.appendChild(wrapper);

  loadVersion();
  loadMemStats();

  autoCheck.addEventListener("change", () => {
    if (autoCheck.checked) {
      refreshTimer = setInterval(loadMemStats, 5000);
    } else {
      if (refreshTimer) {
        clearInterval(refreshTimer);
        refreshTimer = null;
      }
    }
  });

  container._cleanup = () => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  };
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
  const el = document.getElementById("backend-version");
  if (!el) return;
  try {
    const v = await api.getVersion();
    el.textContent = "";
    el.appendChild(
      buildDefinitionList([
        ["Version", v.version],
        ["Go Version", v.goVersion],
        ["OS / Arch", `${v.os} / ${v.arch}`],
        ["Is Beta", v.isBeta ? "Yes" : "No"],
      ]),
    );
  } catch {
    el.textContent = "Failed to load version info";
  }
}

async function loadMemStats() {
  const el = document.getElementById("backend-mem");
  if (!el) return;
  try {
    const m = await api.getMemStats();
    el.textContent = "";
    el.appendChild(
      buildDefinitionList([
        ["Alloc", formatBytes(m.Alloc)],
        ["Total Alloc", formatBytes(m.TotalAlloc)],
        ["Sys", formatBytes(m.Sys)],
        ["Heap Alloc", formatBytes(m.HeapAlloc)],
        ["Heap Sys", formatBytes(m.HeapSys)],
        ["Heap In Use", formatBytes(m.HeapInuse)],
        ["Goroutines", String(m.NumGoroutine || "-")],
      ]),
    );
  } catch {
    el.textContent = "Failed to load memory stats";
  }
}
