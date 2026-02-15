/**
 * @brief  Remotes config view — list, create, edit, delete, export configurations.
 * @details Uses config/providers to render provider-aware option forms for both
 *          create and edit dialogs. Exports config as rclone-compatible INI.
 */

import * as api from "../api.js";
import { showToast } from "../util.js";

/** @type {Array} - Cached provider list from config/providers */
let cachedProviders = null;

/**
 * Render the remotes view.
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
  heading.textContent = "Remotes";
  header.appendChild(heading);

  const btnGroup = document.createElement("div");
  btnGroup.style.display = "flex";
  btnGroup.style.gap = "var(--space-2)";

  const exportBtn = document.createElement("button");
  exportBtn.textContent = "Export Config";
  exportBtn.addEventListener("click", exportConfig);
  btnGroup.appendChild(exportBtn);

  const addBtn = document.createElement("button");
  addBtn.className = "btn-primary";
  addBtn.textContent = "New Remote";
  addBtn.addEventListener("click", () => showCreateDialog(wrapper));
  btnGroup.appendChild(addBtn);

  header.appendChild(btnGroup);

  wrapper.appendChild(header);

  const tableContainer = document.createElement("div");
  tableContainer.id = "remotes-table";
  tableContainer.textContent = "Loading...";
  wrapper.appendChild(tableContainer);

  container.appendChild(wrapper);

  loadRemotes();
}

async function loadRemotes() {
  const el = document.getElementById("remotes-table");
  if (!el) return;

  try {
    const dump = await api.configDump();
    const entries = Object.entries(dump);

    if (entries.length === 0) {
      el.textContent = "No remotes configured.";
      return;
    }

    el.textContent = "";
    const table = document.createElement("table");

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    for (const h of ["Name", "Type", "Actions"]) {
      const th = document.createElement("th");
      th.textContent = h;
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const [name, config] of entries) {
      const tr = document.createElement("tr");

      const tdName = document.createElement("td");
      tdName.textContent = name;
      tr.appendChild(tdName);

      const tdType = document.createElement("td");
      tdType.textContent = config.type || "-";
      tr.appendChild(tdType);

      const tdActions = document.createElement("td");
      tdActions.style.display = "flex";
      tdActions.style.gap = "var(--space-2)";

      const editBtn = document.createElement("button");
      editBtn.className = "btn-small";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () =>
        showEditDialog(name, config, el.closest(".container")),
      );
      tdActions.appendChild(editBtn);

      const delBtn = document.createElement("button");
      delBtn.className = "btn-small btn-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => confirmDelete(name));
      tdActions.appendChild(delBtn);

      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    el.appendChild(table);
  } catch (err) {
    el.textContent = `Failed to load remotes: ${err.message}`;
  }
}

/**
 * Export rclone config as a downloadable .conf INI file.
 */
async function exportConfig() {
  try {
    const dump = await api.configDump();
    const entries = Object.entries(dump);

    if (entries.length === 0) {
      showToast("No remotes to export", "Warning", "warning");
      return;
    }

    const lines = [];
    for (const [name, config] of entries) {
      lines.push(`[${name}]`);
      for (const [key, value] of Object.entries(config)) {
        lines.push(`${key} = ${value}`);
      }
      lines.push("");
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rclone.conf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    showToast("Config exported as rclone.conf", "Success", "success");
  } catch (err) {
    showToast(`Export failed: ${err.message}`, "Error", "danger");
  }
}

async function confirmDelete(name) {
  if (!confirm(`Delete remote "${name}"? This cannot be undone.`)) return;
  try {
    await api.configDelete(name);
    showToast(`Remote "${name}" deleted`, "Success", "success");
    loadRemotes();
  } catch (err) {
    showToast(err.message, "Error", "danger");
  }
}

/**
 * Fetch and cache provider list, sorted alphabetically by name.
 * @returns {Promise<Array>}
 */
async function getProviders() {
  if (cachedProviders) return cachedProviders;
  const result = await api.getProviders();
  cachedProviders = (result.providers || []).sort((a, b) =>
    a.Name.toLowerCase().localeCompare(b.Name.toLowerCase()),
  );
  return cachedProviders;
}

/**
 * Find a provider by type name.
 * @param {string} typeName
 * @returns {object|undefined}
 */
async function findProvider(typeName) {
  const providers = await getProviders();
  return providers.find((p) => p.Name === typeName);
}

// ---- Dialog Helpers ----

/**
 * Add click-outside-to-close behavior to a dialog element.
 * Clicking on the backdrop (outside dialog content) closes it.
 * @param {HTMLDialogElement} dialog
 */
function enableClickOutsideClose(dialog) {
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

// ---- Create Dialog ----

async function showCreateDialog(parent) {
  const existing = parent.querySelector("dialog.remote-dialog");
  if (existing) existing.remove();

  const dialog = document.createElement("dialog");
  dialog.className = "remote-dialog";
  enableClickOutsideClose(dialog);

  const title = document.createElement("h3");
  title.textContent = "New Remote";
  dialog.appendChild(title);

  const form = document.createElement("form");
  form.method = "dialog";

  // Name
  const nameGroup = createFormGroup("Name", "remote-name");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.id = "remote-name";
  nameInput.required = true;
  nameInput.pattern = "[a-zA-Z0-9][a-zA-Z0-9_-]*";
  nameInput.title =
    "Start with letter or number; may contain dashes and underscores";
  nameGroup.appendChild(nameInput);
  form.appendChild(nameGroup);

  // Provider select
  const typeGroup = createFormGroup("Type", "remote-type");
  const typeSelect = document.createElement("select");
  typeSelect.id = "remote-type";
  typeSelect.required = true;

  const defaultOpt = document.createElement("option");
  defaultOpt.value = "";
  defaultOpt.textContent = "Loading providers...";
  typeSelect.appendChild(defaultOpt);
  typeGroup.appendChild(typeSelect);
  form.appendChild(typeGroup);

  // Dynamic params container
  const paramsContainer = document.createElement("div");
  paramsContainer.id = "remote-params";
  form.appendChild(paramsContainer);

  // Actions
  const actions = createDialogActions();
  const cancelBtn = actions.querySelector("[data-role=cancel]");
  const submitBtn = actions.querySelector("[data-role=submit]");
  submitBtn.textContent = "Create";
  cancelBtn.addEventListener("click", () => dialog.close());
  form.appendChild(actions);

  dialog.appendChild(form);
  parent.appendChild(dialog);
  dialog.showModal();

  // Load providers (sorted)
  let providers = [];
  try {
    providers = await getProviders();
    typeSelect.textContent = "";

    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "Select a provider...";
    typeSelect.appendChild(empty);

    for (const p of providers) {
      const opt = document.createElement("option");
      opt.value = p.Name;
      opt.textContent = `${p.Name} - ${p.Description}`;
      typeSelect.appendChild(opt);
    }
  } catch (err) {
    defaultOpt.textContent = `Error: ${err.message}`;
  }

  typeSelect.addEventListener("change", () => {
    const provider = providers.find((p) => p.Name === typeSelect.value);
    renderProviderOptions(paramsContainer, provider, {});
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const remoteName = nameInput.value.trim();
    const remoteType = typeSelect.value;
    if (!remoteName || !remoteType) return;

    const params = collectFormParams(paramsContainer);

    submitBtn.disabled = true;
    submitBtn.textContent = "Creating...";

    try {
      await api.configCreate(remoteName, remoteType, params);
      showToast(`Remote "${remoteName}" created`, "Success", "success");
      dialog.close();
      loadRemotes();
    } catch (err) {
      showToast(err.message, "Error", "danger");
      submitBtn.disabled = false;
      submitBtn.textContent = "Create";
    }
  });
}

// ---- Edit Dialog ----

async function showEditDialog(name, config, parent) {
  const existing = parent.querySelector("dialog.remote-dialog");
  if (existing) existing.remove();

  const dialog = document.createElement("dialog");
  dialog.className = "remote-dialog";
  enableClickOutsideClose(dialog);

  const title = document.createElement("h3");
  title.textContent = `Edit: ${name}`;
  dialog.appendChild(title);

  const form = document.createElement("form");
  form.method = "dialog";

  // Dynamic params container — populated below
  const paramsContainer = document.createElement("div");
  paramsContainer.id = "edit-params";
  paramsContainer.textContent = "Loading options...";
  form.appendChild(paramsContainer);

  // Actions
  const actions = createDialogActions();
  const cancelBtn = actions.querySelector("[data-role=cancel]");
  const submitBtn = actions.querySelector("[data-role=submit]");
  submitBtn.textContent = "Save";
  cancelBtn.addEventListener("click", () => dialog.close());
  form.appendChild(actions);

  dialog.appendChild(form);
  parent.appendChild(dialog);
  dialog.showModal();

  // Fetch provider options for this remote's type
  const currentValues = { ...config };
  delete currentValues.type;

  try {
    const provider = await findProvider(config.type);
    renderProviderOptions(paramsContainer, provider, currentValues);
  } catch {
    // Fallback: render raw config keys as text inputs
    renderRawConfig(paramsContainer, currentValues);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const params = collectFormParams(paramsContainer);

    submitBtn.disabled = true;
    submitBtn.textContent = "Saving...";

    try {
      await api.configUpdate(name, params);
      showToast(`Remote "${name}" updated`, "Success", "success");
      dialog.close();
      loadRemotes();
    } catch (err) {
      showToast(err.message, "Error", "danger");
      submitBtn.disabled = false;
      submitBtn.textContent = "Save";
    }
  });
}

// ---- Provider Options Rendering ----

/**
 * Render provider-aware option fields.
 * Shows all non-advanced options plus any advanced options that have a current
 * value set. Each field has a descriptive label with help tooltip.
 * @param {HTMLElement} container
 * @param {object|undefined} provider - Provider from config/providers
 * @param {Record<string, string>} currentValues - Current config values to pre-fill
 */
function renderProviderOptions(container, provider, currentValues) {
  container.textContent = "";

  if (!provider || !provider.Options) {
    if (Object.keys(currentValues).length > 0) {
      renderRawConfig(container, currentValues);
    }
    return;
  }

  // For local-type remotes, show a root path field at the top
  if (provider.Name === "local") {
    const pathGroup = createFormGroup(
      "Root Path (storage location)",
      "opt-_root_path",
    );
    const pathInput = document.createElement("input");
    pathInput.type = "text";
    pathInput.name = "_root_path";
    pathInput.id = "opt-_root_path";
    pathInput.placeholder = "/path/to/backup/folder";
    pathInput.value = currentValues._root_path || "";
    pathGroup.appendChild(pathInput);

    const hint = document.createElement("small");
    hint.style.color = "var(--muted-foreground)";
    hint.textContent =
      "The folder path on this machine to use as the remote root.";
    pathGroup.appendChild(hint);

    container.appendChild(pathGroup);
  }

  const allOptions = provider.Options;
  const basicOptions = allOptions.filter((o) => !o.Advanced);
  const advancedOptions = allOptions.filter((o) => o.Advanced);

  // Start with basic options + any advanced that already have values
  const initialOptions = [
    ...basicOptions,
    ...advancedOptions.filter((o) => currentValues[o.Name] !== undefined),
  ];

  // Container for the option fields
  const fieldsDiv = document.createElement("div");
  container.appendChild(fieldsDiv);

  // Always show basic options first; advanced options are hidden behind toggle
  renderOptionFields(fieldsDiv, initialOptions, currentValues);

  // Show advanced toggle if there are hidden advanced options
  const hasHiddenAdvanced = advancedOptions.some(
    (o) => currentValues[o.Name] === undefined,
  );

  if (hasHiddenAdvanced) {
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn-small";
    toggleBtn.textContent = "Show Advanced Options";
    toggleBtn.style.marginTop = "var(--space-3)";
    let showingAdvanced = false;

    toggleBtn.addEventListener("click", () => {
      showingAdvanced = !showingAdvanced;
      toggleBtn.textContent = showingAdvanced
        ? "Hide Advanced Options"
        : "Show Advanced Options";
      const opts = showingAdvanced ? allOptions : initialOptions;
      renderOptionFields(fieldsDiv, opts, currentValues);
    });

    container.appendChild(toggleBtn);
  }

  // Append any extra config keys not in provider options
  const providerKeys = new Set(allOptions.map((o) => o.Name));
  for (const [key, value] of Object.entries(currentValues)) {
    if (providerKeys.has(key) || key === "_root_path") continue;
    fieldsDiv.appendChild(createOptionInput(key, null, String(value)));
  }
}

/**
 * Render a list of provider option fields into a container.
 * Preserves current form values when re-rendering (e.g. toggling advanced).
 */
function renderOptionFields(container, options, currentValues) {
  // Save current form values before clearing
  const savedValues = {};
  for (const inp of container.querySelectorAll("input, select")) {
    if (inp.name) savedValues[inp.name] = inp.value;
  }

  container.textContent = "";

  for (const opt of options) {
    // Priority: saved form value > current config value > default
    const currentVal =
      opt.Name in savedValues
        ? savedValues[opt.Name]
        : currentValues[opt.Name] !== undefined
          ? String(currentValues[opt.Name])
          : null;

    container.appendChild(createProviderField(opt, currentVal));
  }
}

/**
 * Create a single provider option form field with label, help text,
 * and appropriate input type.
 */
function createProviderField(opt, currentVal) {
  const group = document.createElement("div");
  group.className = "form-group";

  const label = document.createElement("label");
  label.setAttribute("for", `opt-${opt.Name}`);
  label.textContent = opt.Name;
  if (opt.Help) {
    const helpText = document.createElement("small");
    helpText.style.display = "block";
    helpText.style.fontWeight = "normal";
    helpText.style.color = "var(--muted-foreground)";
    const helpStr =
      opt.Help.length > 120 ? `${opt.Help.slice(0, 120)}...` : opt.Help;
    helpText.textContent = helpStr;
    label.appendChild(helpText);
  }
  group.appendChild(label);

  if (opt.Examples && opt.Examples.length > 0 && opt.Examples.length <= 30) {
    const select = document.createElement("select");
    select.name = opt.Name;
    select.id = `opt-${opt.Name}`;

    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = opt.Default ? `${opt.Default} (default)` : "";
    select.appendChild(emptyOpt);

    for (const ex of opt.Examples) {
      const o = document.createElement("option");
      o.value = ex.Value;
      o.textContent = ex.Help ? `${ex.Value} - ${ex.Help}` : ex.Value;
      if (currentVal !== null && ex.Value === currentVal) o.selected = true;
      select.appendChild(o);
    }
    // If current value isn't in examples, add it
    if (
      currentVal &&
      !opt.Examples.some((ex) => ex.Value === currentVal) &&
      currentVal !== opt.Default
    ) {
      const custom = document.createElement("option");
      custom.value = currentVal;
      custom.textContent = `${currentVal} (current)`;
      custom.selected = true;
      select.appendChild(custom);
    }
    group.appendChild(select);
  } else {
    const input = document.createElement("input");
    input.type = opt.IsPassword ? "password" : "text";
    input.name = opt.Name;
    input.id = `opt-${opt.Name}`;
    input.value = currentVal ?? opt.Default ?? "";
    input.placeholder = opt.Default || "";
    if (opt.Required) input.required = true;
    group.appendChild(input);
  }

  return group;
}

/**
 * Create a simple text input for an unknown/extra config key.
 */
function createOptionInput(key, label, value) {
  const group = document.createElement("div");
  group.className = "form-group";
  const lbl = document.createElement("label");
  lbl.textContent = label || key;
  lbl.setAttribute("for", `opt-${key}`);
  group.appendChild(lbl);
  const input = document.createElement("input");
  input.type = "text";
  input.name = key;
  input.id = `opt-${key}`;
  input.value = value || "";
  group.appendChild(input);
  return group;
}

/**
 * Fallback: render raw config keys as plain text inputs.
 */
function renderRawConfig(container, config) {
  container.textContent = "";
  for (const [key, value] of Object.entries(config)) {
    container.appendChild(createOptionInput(key, null, String(value)));
  }
}

// ---- Shared Helpers ----

/**
 * Collect non-empty params from all inputs/selects in a container.
 * @param {HTMLElement} container
 * @returns {Record<string, string>}
 */
function collectFormParams(container) {
  const params = {};
  const inputs = container.querySelectorAll("input, select");
  for (const inp of inputs) {
    if (inp.value) params[inp.name] = inp.value;
  }
  return params;
}

/**
 * Create a form group with a label.
 * @param {string} text - Label text
 * @param {string} forId - ID of the associated input
 * @returns {HTMLElement}
 */
function createFormGroup(text, forId) {
  const group = document.createElement("div");
  group.className = "form-group";
  const label = document.createElement("label");
  label.textContent = text;
  label.setAttribute("for", forId);
  group.appendChild(label);
  return group;
}

/**
 * Create standard dialog action buttons (Cancel + Submit).
 * @returns {HTMLElement}
 */
function createDialogActions() {
  const actions = document.createElement("div");
  actions.style.display = "flex";
  actions.style.gap = "var(--space-2)";
  actions.style.justifyContent = "flex-end";
  actions.style.marginTop = "var(--space-4)";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Cancel";
  cancelBtn.dataset.role = "cancel";
  actions.appendChild(cancelBtn);

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn-primary";
  submitBtn.dataset.role = "submit";
  actions.appendChild(submitBtn);

  return actions;
}
