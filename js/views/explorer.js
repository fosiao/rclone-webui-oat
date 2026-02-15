/**
 * @brief  Dual-pane file explorer — core feature for browsing and managing files.
 * @details Supports navigation, breadcrumbs, new folder, delete, upload,
 *          copy/move between panes, column sorting, and client-side filtering.
 */

import * as api from "../api.js";
import { formatBytes, formatDate, debounce, showToast } from "../util.js";

/**
 * Render the explorer view.
 * @param {HTMLElement} container
 */
export function render(container) {
  const wrapper = document.createElement("div");
  wrapper.className = "container";
  wrapper.style.padding = "var(--space-4)";

  const heading = document.createElement("h2");
  heading.textContent = "Explorer";
  wrapper.appendChild(heading);

  const grid = document.createElement("div");
  grid.className = "row";

  const leftCol = document.createElement("div");
  leftCol.className = "col-6";
  leftCol.appendChild(createPane("left"));

  const rightCol = document.createElement("div");
  rightCol.className = "col-6";
  rightCol.appendChild(createPane("right"));

  grid.append(leftCol, rightCol);
  wrapper.appendChild(grid);
  container.appendChild(wrapper);

  // Sort header delegation — scoped to wrapper, cleaned up on route change
  const sortHandler = (e) => {
    const th = e.target.closest("th.sortable[data-sort-key]");
    if (!th) return;
    toggleSort(th.dataset.side, th.dataset.sortKey);
  };
  wrapper.addEventListener("click", sortHandler);

  initPanes();

  container._cleanup = () => {
    wrapper.removeEventListener("click", sortHandler);
  };
}

/**
 * Create a single explorer pane.
 * @param {string} side - "left" or "right"
 * @returns {HTMLElement}
 */
function createPane(side) {
  const pane = document.createElement("div");
  pane.className = "explorer-pane card";
  pane.id = `pane-${side}`;
  pane.style.padding = "var(--space-3)";

  // Toolbar: remote select + actions
  const toolbar = document.createElement("div");
  toolbar.className = "explorer-toolbar";

  const remoteSelect = document.createElement("select");
  remoteSelect.id = `remote-${side}`;
  remoteSelect.className = "explorer-remote-select";
  toolbar.appendChild(remoteSelect);

  const actionBtns = document.createElement("div");
  actionBtns.className = "explorer-actions";

  const newFolderBtn = document.createElement("button");
  newFolderBtn.className = "btn-small";
  newFolderBtn.textContent = "New Folder";
  newFolderBtn.title = "Create new folder";
  newFolderBtn.setAttribute("aria-label", "Create new folder");
  newFolderBtn.dataset.action = "newfolder";
  newFolderBtn.dataset.side = side;
  actionBtns.appendChild(newFolderBtn);

  const uploadBtn = document.createElement("button");
  uploadBtn.className = "btn-small";
  uploadBtn.textContent = "Upload";
  uploadBtn.title = "Upload file";
  uploadBtn.setAttribute("aria-label", "Upload file");
  uploadBtn.dataset.action = "upload";
  uploadBtn.dataset.side = side;
  actionBtns.appendChild(uploadBtn);

  const refreshBtn = document.createElement("button");
  refreshBtn.className = "btn-small";
  refreshBtn.textContent = "Refresh";
  refreshBtn.setAttribute("aria-label", "Refresh file list");
  refreshBtn.dataset.action = "refresh";
  refreshBtn.dataset.side = side;
  actionBtns.appendChild(refreshBtn);

  toolbar.appendChild(actionBtns);
  pane.appendChild(toolbar);

  // Breadcrumb
  const breadcrumb = document.createElement("nav");
  breadcrumb.className = "breadcrumb";
  breadcrumb.id = `breadcrumb-${side}`;
  pane.appendChild(breadcrumb);

  // Filter input
  const filterInput = document.createElement("input");
  filterInput.type = "search";
  filterInput.placeholder = "Filter files...";
  filterInput.setAttribute("aria-label", "Filter files");
  filterInput.className = "explorer-filter";
  filterInput.id = `filter-${side}`;
  pane.appendChild(filterInput);

  // File table
  const tableWrapper = document.createElement("div");
  tableWrapper.className = "explorer-table-wrap";

  const table = document.createElement("table");
  table.className = "explorer-table";
  table.id = `table-${side}`;

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  const checkTh = document.createElement("th");
  checkTh.style.width = "2rem";
  const checkAll = document.createElement("input");
  checkAll.type = "checkbox";
  checkAll.dataset.action = "selectall";
  checkAll.dataset.side = side;
  checkTh.appendChild(checkAll);
  headerRow.appendChild(checkTh);

  for (const col of [
    { key: "Name", label: "Name" },
    { key: "Size", label: "Size" },
    { key: "ModTime", label: "Modified" },
  ]) {
    const th = document.createElement("th");
    th.textContent = col.label;
    th.dataset.sortKey = col.key;
    th.dataset.side = side;
    th.style.cursor = "pointer";
    th.classList.add("sortable");
    headerRow.appendChild(th);
  }

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  tbody.id = `tbody-${side}`;
  table.appendChild(tbody);

  tableWrapper.appendChild(table);
  pane.appendChild(tableWrapper);

  // Transfer actions (copy/move to other pane)
  const transferBar = document.createElement("div");
  transferBar.className = "explorer-transfer";

  const copyBtn = document.createElement("button");
  copyBtn.className = "btn-small";
  copyBtn.textContent = side === "left" ? "Copy >" : "< Copy";
  copyBtn.dataset.action = "copy";
  copyBtn.dataset.side = side;
  transferBar.appendChild(copyBtn);

  const moveBtn = document.createElement("button");
  moveBtn.className = "btn-small";
  moveBtn.textContent = side === "left" ? "Move >" : "< Move";
  moveBtn.dataset.action = "move";
  moveBtn.dataset.side = side;
  transferBar.appendChild(moveBtn);

  const deleteBtn = document.createElement("button");
  deleteBtn.className = "btn-small btn-danger";
  deleteBtn.textContent = "Delete";
  deleteBtn.dataset.action = "delete";
  deleteBtn.dataset.side = side;
  transferBar.appendChild(deleteBtn);

  pane.appendChild(transferBar);

  // Status
  const status = document.createElement("small");
  status.className = "explorer-status";
  status.id = `status-${side}`;
  pane.appendChild(status);

  return pane;
}

/** @type {Record<string, {fs: string, path: string, files: Array, sortKey: string, sortAsc: boolean}>} */
const paneState = {
  left: { fs: "", path: "", files: [], sortKey: "Name", sortAsc: true },
  right: { fs: "", path: "", files: [], sortKey: "Name", sortAsc: true },
};

/**
 * Initialize both panes with a single remotes fetch to avoid concurrent XHR
 * auth issues (browser may not cache Basic Auth credentials in time for the
 * second parallel request).
 */
async function initPanes() {
  let remotes = [];
  try {
    const result = await api.listRemotes();
    remotes = result.remotes || [];
  } catch {
    // Will show error in both selects below
  }

  for (const side of ["left", "right"]) {
    initPaneWithRemotes(side, remotes);
  }
}

function initPaneWithRemotes(side, remotes) {
  const select = document.getElementById(`remote-${side}`);
  if (!select) return;

  select.textContent = "";

  const emptyOpt = document.createElement("option");
  emptyOpt.value = "";
  emptyOpt.textContent = "Select remote...";
  select.appendChild(emptyOpt);

  for (const r of remotes) {
    const opt = document.createElement("option");
    opt.value = `${r}:`;
    opt.textContent = r;
    select.appendChild(opt);
  }

  // Event delegation for all pane actions
  const pane = document.getElementById(`pane-${side}`);
  if (!pane) return;

  pane.addEventListener("click", handlePaneClick);

  select.addEventListener("change", async () => {
    paneState[side].fs = select.value;
    paneState[side].path = "";

    // For local remotes with a stored root path, use it as initial directory
    if (select.value) {
      try {
        const remoteName = select.value.replace(/:$/, "");
        const cfg = await api.configGet(remoteName);
        if (cfg.type === "local" && cfg._root_path) {
          paneState[side].path = cfg._root_path;
        }
      } catch {
        // Ignore — just start from root
      }
      loadFiles(side);
    }
  });

  // Filter
  const filterInput = document.getElementById(`filter-${side}`);
  if (filterInput) {
    filterInput.addEventListener(
      "input",
      debounce(() => renderFileTable(side), 200),
    );
  }
}

function handlePaneClick(e) {
  const target = e.target.closest("[data-action]");
  if (!target) return;

  const action = target.dataset.action;
  const side = target.dataset.side;

  switch (action) {
    case "navigate":
      navigateTo(side, target.dataset.path);
      break;
    case "navigateUp":
      navigateUp(side);
      break;
    case "selectall":
      toggleSelectAll(side, target.checked);
      break;
    case "newfolder":
      showNewFolderDialog(side);
      break;
    case "upload":
      triggerUpload(side);
      break;
    case "refresh":
      loadFiles(side);
      break;
    case "copy":
      transferSelected(side, "copy");
      break;
    case "move":
      transferSelected(side, "move");
      break;
    case "delete":
      deleteSelected(side);
      break;
  }
}

async function loadFiles(side) {
  const state = paneState[side];
  if (!state.fs) return;

  const tbody = document.getElementById(`tbody-${side}`);
  const status = document.getElementById(`status-${side}`);
  if (!tbody) return;

  tbody.textContent = "";
  const loadingRow = document.createElement("tr");
  const loadingCell = document.createElement("td");
  loadingCell.colSpan = 4;
  loadingCell.textContent = "Loading...";
  loadingCell.className = "explorer-loading";
  loadingRow.appendChild(loadingCell);
  tbody.appendChild(loadingRow);

  try {
    const result = await api.listFiles(state.fs, state.path);
    state.files = result.list || [];
    renderBreadcrumb(side);
    renderFileTable(side);
    if (status) {
      status.textContent = `${state.files.length} items`;
    }
  } catch (err) {
    tbody.textContent = "";
    const errRow = document.createElement("tr");
    const errCell = document.createElement("td");
    errCell.colSpan = 4;
    errCell.textContent = `Error: ${err.message}`;
    errRow.appendChild(errCell);
    tbody.appendChild(errRow);
  }
}

function renderBreadcrumb(side) {
  const state = paneState[side];
  const nav = document.getElementById(`breadcrumb-${side}`);
  if (!nav) return;

  nav.textContent = "";

  // Root link
  const rootLink = document.createElement("a");
  rootLink.href = "#";
  rootLink.textContent = state.fs || "root";
  rootLink.dataset.action = "navigate";
  rootLink.dataset.path = "";
  rootLink.dataset.side = side;
  rootLink.addEventListener("click", (e) => {
    e.preventDefault();
    navigateTo(side, "");
  });
  nav.appendChild(rootLink);

  if (!state.path) return;

  const parts = state.path.split("/").filter(Boolean);
  let cumulative = "";
  for (const part of parts) {
    const sep = document.createTextNode(" / ");
    nav.appendChild(sep);

    cumulative += (cumulative ? "/" : "") + part;
    const link = document.createElement("a");
    link.href = "#";
    link.textContent = part;
    const linkPath = cumulative;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      navigateTo(side, linkPath);
    });
    nav.appendChild(link);
  }
}

function renderFileTable(side) {
  const state = paneState[side];
  const tbody = document.getElementById(`tbody-${side}`);
  if (!tbody) return;

  tbody.textContent = "";

  // Filter
  const filterInput = document.getElementById(`filter-${side}`);
  const filterText = filterInput ? filterInput.value.toLowerCase() : "";

  let files = state.files;
  if (filterText) {
    files = files.filter((f) => f.Name.toLowerCase().includes(filterText));
  }

  // Sort
  const sorted = [...files].sort((a, b) => {
    const key = state.sortKey;
    let av = a[key];
    let bv = b[key];

    // Directories first
    const aDir = a.IsDir ? 0 : 1;
    const bDir = b.IsDir ? 0 : 1;
    if (aDir !== bDir) return aDir - bDir;

    if (key === "Size") {
      av = av || 0;
      bv = bv || 0;
      return state.sortAsc ? av - bv : bv - av;
    }
    if (key === "ModTime") {
      av = new Date(av || 0).getTime();
      bv = new Date(bv || 0).getTime();
      return state.sortAsc ? av - bv : bv - av;
    }
    // Name
    av = String(av || "").toLowerCase();
    bv = String(bv || "").toLowerCase();
    const cmp = av.localeCompare(bv);
    return state.sortAsc ? cmp : -cmp;
  });

  // Parent directory link
  if (state.path) {
    const upRow = document.createElement("tr");
    upRow.className = "explorer-row-up";

    const upCheck = document.createElement("td");
    upRow.appendChild(upCheck);

    const upName = document.createElement("td");
    upName.colSpan = 3;
    const upLink = document.createElement("a");
    upLink.href = "#";
    upLink.textContent = ".. (parent directory)";
    upLink.addEventListener("click", (e) => {
      e.preventDefault();
      navigateUp(side);
    });
    upName.appendChild(upLink);
    upRow.appendChild(upName);
    tbody.appendChild(upRow);
  }

  for (const file of sorted) {
    const tr = document.createElement("tr");

    // Checkbox
    const tdCheck = document.createElement("td");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "file-checkbox";
    checkbox.dataset.name = file.Name;
    checkbox.dataset.isDir = String(file.IsDir);
    tdCheck.appendChild(checkbox);
    tr.appendChild(tdCheck);

    // Name
    const tdName = document.createElement("td");
    if (file.IsDir) {
      const link = document.createElement("a");
      link.href = "#";
      link.textContent = `${file.Name}/`;
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const newPath = state.path ? `${state.path}/${file.Name}` : file.Name;
        navigateTo(side, newPath);
      });
      tdName.appendChild(link);
    } else {
      const span = document.createElement("span");
      span.textContent = file.Name;
      tdName.appendChild(span);
    }
    tr.appendChild(tdName);

    // Size
    const tdSize = document.createElement("td");
    tdSize.textContent = file.IsDir ? "-" : formatBytes(file.Size);
    tr.appendChild(tdSize);

    // Modified
    const tdMod = document.createElement("td");
    tdMod.textContent = formatDate(file.ModTime);
    tr.appendChild(tdMod);

    tbody.appendChild(tr);
  }

  if (sorted.length === 0 && !state.path) {
    const emptyRow = document.createElement("tr");
    const emptyCell = document.createElement("td");
    emptyCell.colSpan = 4;
    emptyCell.textContent = "Empty directory";
    emptyRow.appendChild(emptyCell);
    tbody.appendChild(emptyRow);
  }
}

function navigateTo(side, path) {
  paneState[side].path = path;
  loadFiles(side);
}

function navigateUp(side) {
  const parts = paneState[side].path.split("/").filter(Boolean);
  parts.pop();
  paneState[side].path = parts.join("/");
  loadFiles(side);
}

function toggleSort(side, key) {
  const state = paneState[side];
  if (state.sortKey === key) {
    state.sortAsc = !state.sortAsc;
  } else {
    state.sortKey = key;
    state.sortAsc = true;
  }
  renderFileTable(side);
}

function toggleSelectAll(side, checked) {
  const tbody = document.getElementById(`tbody-${side}`);
  if (!tbody) return;
  const checkboxes = tbody.querySelectorAll(".file-checkbox");
  for (const cb of checkboxes) {
    cb.checked = checked;
  }
}

function getSelectedFiles(side) {
  const tbody = document.getElementById(`tbody-${side}`);
  if (!tbody) return [];
  const checked = tbody.querySelectorAll(".file-checkbox:checked");
  return Array.from(checked).map((cb) => ({
    name: cb.dataset.name,
    isDir: cb.dataset.isDir === "true",
  }));
}

function showNewFolderDialog(side) {
  const state = paneState[side];
  if (!state.fs) {
    showToast("Select a remote first", "Warning", "warning");
    return;
  }

  const folderName = prompt("New folder name:")?.trim();
  if (!folderName) return;

  // Validate folder name: single path component only, no traversal or invalid chars
  if (
    folderName.length > 255 ||
    /[<>:"|?*\\/\x00-\x1f]/.test(folderName) ||
    /^\.+$/.test(folderName) ||
    folderName.includes("..") ||
    folderName.includes("/") ||
    folderName.includes("\\")
  ) {
    showToast(
      "Invalid folder name: avoid special characters and path separators",
      "Error",
      "danger",
    );
    return;
  }

  const remotePath = state.path ? `${state.path}/${folderName}` : folderName;

  api
    .mkdir(state.fs, remotePath)
    .then(() => {
      showToast(`Folder "${folderName}" created`, "Success", "success");
      loadFiles(side);
    })
    .catch((err) => {
      showToast(err.message, "Error", "danger");
    });
}

function triggerUpload(side) {
  const state = paneState[side];
  if (!state.fs) {
    showToast("Select a remote first", "Warning", "warning");
    return;
  }

  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  input.style.display = "none";
  document.body.appendChild(input);
  input.addEventListener("change", async () => {
    const files = input.files;
    if (!files || files.length === 0) {
      input.remove();
      return;
    }

    for (const file of files) {
      try {
        await api.uploadFile(state.fs, state.path, file);
        const safeName = file.name.replace(/[<>&"']/g, "");
        showToast(`Uploaded "${safeName}"`, "Success", "success");
      } catch (err) {
        showToast(`Upload failed: ${err.message}`, "Error", "danger");
      }
    }
    input.remove();
    loadFiles(side);
  });
  input.click();
}

async function transferSelected(side, mode) {
  const otherSide = side === "left" ? "right" : "left";
  const srcState = paneState[side];
  const dstState = paneState[otherSide];

  if (!srcState.fs || !dstState.fs) {
    showToast("Both panes must have a remote selected", "Warning", "warning");
    return;
  }

  const selected = getSelectedFiles(side);
  if (selected.length === 0) {
    showToast("No files selected", "Warning", "warning");
    return;
  }

  const action = mode === "copy" ? "Copy" : "Move";
  if (
    !confirm(
      `${action} ${selected.length} item(s) to ${dstState.fs}${dstState.path}?`,
    )
  ) {
    return;
  }

  for (const file of selected) {
    const srcRemote = srcState.path
      ? `${srcState.path}/${file.name}`
      : file.name;
    const dstRemote = dstState.path
      ? `${dstState.path}/${file.name}`
      : file.name;

    try {
      if (file.isDir) {
        const srcFs = `${srcState.fs}${srcRemote}`;
        const dstFs = `${dstState.fs}${dstRemote}`;
        if (mode === "copy") {
          await api.copyDir(srcFs, dstFs);
        } else {
          await api.moveDir(srcFs, dstFs);
        }
      } else {
        if (mode === "copy") {
          await api.copyFile(srcState.fs, srcRemote, dstState.fs, dstRemote);
        } else {
          await api.moveFile(srcState.fs, srcRemote, dstState.fs, dstRemote);
        }
      }
      showToast(`${action}: ${file.name}`, "Success", "success");
    } catch (err) {
      showToast(`${action} failed: ${err.message}`, "Error", "danger");
    }
  }

  loadFiles(side);
  loadFiles(otherSide);
}

async function deleteSelected(side) {
  const state = paneState[side];
  const selected = getSelectedFiles(side);

  if (selected.length === 0) {
    showToast("No files selected", "Warning", "warning");
    return;
  }

  if (!confirm(`Delete ${selected.length} item(s)? This cannot be undone.`)) {
    return;
  }

  for (const file of selected) {
    const remotePath = state.path ? `${state.path}/${file.name}` : file.name;

    try {
      if (file.isDir) {
        await api.purge(state.fs, remotePath);
      } else {
        await api.deleteFile(state.fs, remotePath);
      }
      showToast(`Deleted: ${file.name}`, "Success", "success");
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, "Error", "danger");
    }
  }

  loadFiles(side);
}
