/**
 * @brief  Mounts view — list, mount, and unmount filesystem mounts.
 */

import * as api from "../api.js";
import { showToast } from "../util.js";

/**
 * Render the mounts view.
 * @param {HTMLElement} container
 */
export function render(container) {
  const wrapper = document.createElement("div");
  wrapper.className = "container";
  wrapper.style.padding = "var(--space-6)";

  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.justifyContent = "space-between";
  header.style.alignItems = "center";

  const heading = document.createElement("h2");
  heading.textContent = "Mounts";
  header.appendChild(heading);

  const btnGroup = document.createElement("div");
  btnGroup.style.display = "flex";
  btnGroup.style.gap = "var(--space-2)";

  const addBtn = document.createElement("button");
  addBtn.className = "btn-primary";
  addBtn.textContent = "New Mount";
  addBtn.addEventListener("click", () => showMountDialog(wrapper));
  btnGroup.appendChild(addBtn);

  const unmountAllBtn = document.createElement("button");
  unmountAllBtn.className = "btn-danger";
  unmountAllBtn.textContent = "Unmount All";
  unmountAllBtn.addEventListener("click", async () => {
    if (!confirm("Unmount all mount points?")) return;
    try {
      await api.unmountAll();
      showToast("All mounts removed", "Success", "success");
      loadMounts();
    } catch (err) {
      showToast(err.message, "Error", "danger");
    }
  });
  btnGroup.appendChild(unmountAllBtn);

  header.appendChild(btnGroup);
  wrapper.appendChild(header);

  const tableContainer = document.createElement("div");
  tableContainer.id = "mounts-table";
  tableContainer.textContent = "Loading...";
  wrapper.appendChild(tableContainer);

  container.appendChild(wrapper);

  loadMounts();
}

async function loadMounts() {
  const el = document.getElementById("mounts-table");
  if (!el) return;

  try {
    const result = await api.listMounts();
    const mounts = result.mountPoints || [];

    if (mounts.length === 0) {
      el.textContent = "No active mounts.";
      return;
    }

    el.textContent = "";
    const table = document.createElement("table");

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    for (const h of ["Remote", "Mount Point", "Type", "Actions"]) {
      const th = document.createElement("th");
      th.textContent = h;
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const m of mounts) {
      const tr = document.createElement("tr");

      const tdFs = document.createElement("td");
      tdFs.textContent = m.Fs || "-";
      tr.appendChild(tdFs);

      const tdPath = document.createElement("td");
      tdPath.textContent = m.MountPoint || "-";
      tr.appendChild(tdPath);

      const tdType = document.createElement("td");
      tdType.textContent = m.MountedOn || m.MountType || "-";
      tr.appendChild(tdType);

      const tdActions = document.createElement("td");
      const unmountBtn = document.createElement("button");
      unmountBtn.className = "btn-small btn-danger";
      unmountBtn.textContent = "Unmount";
      unmountBtn.addEventListener("click", async () => {
        try {
          await api.unmount(m.MountPoint);
          showToast(`Unmounted ${m.MountPoint}`, "Success", "success");
          loadMounts();
        } catch (err) {
          showToast(err.message, "Error", "danger");
        }
      });
      tdActions.appendChild(unmountBtn);
      tr.appendChild(tdActions);

      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    el.appendChild(table);
  } catch (err) {
    el.textContent = `Failed to load mounts: ${err.message}`;
  }
}

async function showMountDialog(parent) {
  const existing = parent.querySelector("dialog.mount-dialog");
  if (existing) existing.remove();

  const dialog = document.createElement("dialog");
  dialog.className = "mount-dialog";
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  const title = document.createElement("h3");
  title.textContent = "New Mount";
  dialog.appendChild(title);

  const form = document.createElement("form");
  form.method = "dialog";

  // Remote select
  const fsGroup = document.createElement("div");
  fsGroup.className = "form-group";
  const fsLabel = document.createElement("label");
  fsLabel.textContent = "Remote";
  fsLabel.setAttribute("for", "mount-fs");
  fsGroup.appendChild(fsLabel);
  const fsSelect = document.createElement("select");
  fsSelect.id = "mount-fs";
  fsSelect.required = true;
  const loadingOpt = document.createElement("option");
  loadingOpt.textContent = "Loading...";
  fsSelect.appendChild(loadingOpt);
  fsGroup.appendChild(fsSelect);
  form.appendChild(fsGroup);

  // Mount point
  const mpGroup = document.createElement("div");
  mpGroup.className = "form-group";
  const mpLabel = document.createElement("label");
  mpLabel.textContent = "Mount Point";
  mpLabel.setAttribute("for", "mount-point");
  mpGroup.appendChild(mpLabel);
  const mpInput = document.createElement("input");
  mpInput.type = "text";
  mpInput.id = "mount-point";
  mpInput.required = true;
  mpInput.placeholder = "/mnt/remote";
  mpGroup.appendChild(mpInput);
  form.appendChild(mpGroup);

  // Actions
  const actions = document.createElement("div");
  actions.style.display = "flex";
  actions.style.gap = "var(--space-2)";
  actions.style.justifyContent = "flex-end";
  actions.style.marginTop = "var(--space-4)";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", () => dialog.close());
  actions.appendChild(cancelBtn);

  const mountBtn = document.createElement("button");
  mountBtn.type = "submit";
  mountBtn.className = "btn-primary";
  mountBtn.textContent = "Mount";
  actions.appendChild(mountBtn);

  form.appendChild(actions);
  dialog.appendChild(form);
  parent.appendChild(dialog);

  dialog.showModal();

  // Load remotes
  try {
    const result = await api.listRemotes();
    const remotes = result.remotes || [];
    fsSelect.textContent = "";
    for (const r of remotes) {
      const opt = document.createElement("option");
      opt.value = `${r}:`;
      opt.textContent = r;
      fsSelect.appendChild(opt);
    }
  } catch (err) {
    loadingOpt.textContent = `Error: ${err.message}`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    mountBtn.disabled = true;
    mountBtn.textContent = "Mounting...";

    try {
      await api.mount(fsSelect.value, mpInput.value);
      showToast(
        `Mounted ${fsSelect.value} at ${mpInput.value}`,
        "Success",
        "success",
      );
      dialog.close();
      loadMounts();
    } catch (err) {
      showToast(err.message, "Error", "danger");
      mountBtn.disabled = false;
      mountBtn.textContent = "Mount";
    }
  });
}
