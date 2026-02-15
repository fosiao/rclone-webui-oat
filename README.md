# rclone-webui-oat

A zero-build, vanilla JavaScript web UI for rclone, replacing the React-based
rclone-webui-react. Uses the [OAT](https://oat.ink/) UI library for styling
and components.

## Prerequisites

[rclone](https://rclone.org/install/) must be installed and available in PATH.

https://rclone.org/rc documents the RC API used by this UI. The UI is served via `rclone rcd --rc-files .`, which serves the static files in this directory and provides the RC API on the same port.

## Running

**Linux / macOS:**
```bash
./run.sh
```

**Windows:**
```
run.bat
```

The scripts auto-open the browser. Configure via environment variables:

| Variable | Default | Description |
|---|---|---|
| `RCLONE_WEBUI_PORT` | `5572` | HTTP port |
| `RCLONE_WEBUI_USER` | `admin` | Basic Auth username |
| `RCLONE_WEBUI_PASS` | `admin` | Basic Auth password |

**Manual launch** (equivalent to what the scripts do):
```bash
rclone rcd --rc-addr :5572 --rc-user admin --rc-pass admin --rc-files .
```

**Do NOT use `--rc-serve`** — that serves rclone's built-in React GUI and
conflicts with `--rc-files`.

---

## Design

### Goals

- **Zero build step** — no bundler, no transpiler, no node_modules. Static
  files served directly by rclone's `--rc-files`.
- **Minimal footprint** — vanilla ES modules + OAT (single CSS + JS file).
- **Full rclone RC coverage** — dashboard, file explorer, remote config,
  mounts, backend info, config export.
- **Browser-native auth** — no custom login form. rclone enforces HTTP Basic
  Auth; the browser's native 401 dialog handles credentials.

### Tech Stack

| Layer   | Technology         | Notes                                      |
|---------|--------------------|---------------------------------------------|
| CSS     | OAT (`vendor/`)    | Sidebar layout, cards, forms, toasts        |
| JS      | Vanilla ES modules | No framework, no build                      |
| API     | XMLHttpRequest     | Not fetch() — see Auth section below        |
| Auth    | HTTP Basic Auth    | Browser-native 401 dialog, no app login     |
| Routing | Hash-based SPA     | `#/dashboard`, `#/explorer`, etc.           |

### Why XMLHttpRequest Instead of fetch()

`fetch()` does **not** reliably send browser-cached HTTP Basic Auth credentials
for POST requests in all browsers. `XMLHttpRequest` with `withCredentials: true`
does. This is the single most critical implementation detail in this project.

### rclone RC API

The rclone RC API is **not RESTful**. It is a JSON-RPC-style API:

- Every endpoint is `POST /<command>` (e.g., `POST /config/create`)
- Parameters go in the JSON request body
- There is no GET/PUT/DELETE distinction or resource-based URL structure
- Auth is HTTP Basic Auth enforced by rclone's `--rc-user` / `--rc-pass`

Key API quirks:
- `config/create` and `config/update` require params wrapped in a `parameters`
  key: `{ name, type, parameters: { ... } }` — NOT spread at top level.
- `config/update` does NOT take a `type` parameter (unlike `config/create`).
- Async operations (copy, move, sync) use `_async: true` and return a job ID.

### No Login Form

rclone's `--rc-user` / `--rc-pass` triggers the browser's native HTTP 401
Basic Auth dialog. Adding an app-level login form creates a confusing
double-auth flow. If the page loaded, auth succeeded. No login view, no
logout button, no credentials in sessionStorage.

### No Build System

The entire UI is static files served by rclone. No bundler means instant
iteration (edit, refresh), no node_modules, no CI build step, trivially
portable. Trade-off: no TypeScript, no tree-shaking, no minification.
Acceptable for ~700 lines of app JS.

---

## File Structure

```
rclone-webui-oat/
├── index.html              # HTML shell: sidebar nav + main content area
├── app.css                 # App-specific styles (explorer, cards, buttons)
├── run.sh                  # Launch script for Linux/macOS
├── run.bat                 # Launch script for Windows
├── README.md               # This file (design documentation)
│
├── js/
│   ├── api.js              # XHR-based rclone RC client (all API calls)
│   ├── app.js              # Entry: router setup, theme toggle, sidebar
│   ├── router.js           # Hash-based SPA router with view cleanup
│   ├── util.js             # formatBytes, formatDate, debounce, showToast
│   └── views/
│       ├── dashboard.js    # Stats, version, bandwidth, active jobs
│       ├── explorer.js     # Dual-pane file manager
│       ├── remotes.js      # Remote CRUD, provider-aware forms, config export
│       ├── mounts.js       # Mount/unmount filesystem mounts
│       └── backend.js      # Version info, memory stats
│
└── vendor/
    ├── oat.css             # OAT framework CSS (MIT)
    └── oat.js              # OAT framework JS (MIT)
```

### Module Responsibilities

**api.js** — Single point for all backend communication. Every rclone RC
command goes through `rc()` which creates an XHR with `withCredentials: true`.
Exports named functions per RC endpoint. Upload uses multipart FormData.

**router.js** — Hash-based SPA router (~30 lines). Views register via
`router.register(path, renderFn)`. Each view receives `<main>` and can set
`container._cleanup` for teardown (clear intervals, remove listeners).

**app.js** — Wires routes, sidebar active-link tracking, theme toggle,
mobile sidebar toggle. No auth logic.

**util.js** — Pure utility functions. `showToast()` delegates to OAT's
`ot.toast()` with `placement: "bottom-right"` to avoid blocking header buttons.

---

## Features

### Dashboard
- Rclone version display
- Live transfer statistics (polled every 5s, in-place DOM updates)
- Bandwidth rate limiting control
- Active jobs table with stop buttons and progress bars
- Only non-finished jobs shown to reduce noise

### Dual-Pane Explorer
- Two independent file browser panes
- Each pane: remote selector, breadcrumb nav, sortable columns, filter input
- File operations: new folder, upload, delete, copy/move between panes
- Checkbox selection for bulk operations
- Column sorting (name, size, date) with directories-first
- Single `listRemotes()` call shared by both panes to avoid concurrent XHR
  auth race conditions

### Remote Config
- List all configured remotes with type
- Create new remote with provider-aware option forms (sorted alphabetically)
- Edit existing remote with proper labeled fields, help text, dropdowns
- **Local remotes** — dedicated "Root Path" field for specifying the storage
  directory; Explorer auto-navigates to this path when the remote is selected
- Advanced options hidden behind toggle button (not shown by default)
- Click outside dialog or press Esc to close create/edit dialogs
- Delete with confirmation
- **Export Config** — download all remotes as `rclone.conf` INI file,
  directly usable by rclone CLI at `~/.config/rclone/rclone.conf`

### Mounts
- List active mount points with remote, path, type
- Create new mount (remote selector + mount path)
- Unmount individual or all mounts

### Backend Info
- Rclone version, Go version, OS/arch, beta status
- Go runtime memory stats with optional 5s auto-refresh

---

## Design Decisions

### In-Place DOM Updates (Dashboard)
Stats and job lists update `textContent` of existing elements rather than
rebuilding the DOM tree each poll. Eliminates flicker and reduces GC pressure
on the 5-second cycle.

### Single Remote Fetch (Explorer)
Both explorer panes share one `listRemotes()` call. Two concurrent XHR
requests with HTTP Basic Auth can race — the browser may not have cached
credentials from the first 401 challenge when the second fires.

### Provider-Aware Config Forms
Create and edit dialogs use `config/providers` to render proper form fields
with help text, dropdown examples, and password inputs. Non-advanced options
shown by default; advanced options appear only if they already have values.
Provider list is cached and sorted case-insensitively.

### Toast Placement
Toasts render at `bottom-right` to avoid overlapping header action buttons.

---

## Rclone RC API Endpoints Used

- **Core**: `core/version`, `core/stats`, `core/memstats`, `core/bwlimit`
- **Config**: `config/listremotes`, `config/providers`, `config/dump`,
  `config/get`, `config/create`, `config/update`, `config/delete`
- **Operations**: `operations/list`, `operations/mkdir`,
  `operations/deletefile`, `operations/purge`, `operations/fsinfo`,
  `operations/about`, `operations/cleanup`, `operations/copyfile`,
  `operations/movefile`, `operations/uploadfile`
- **Sync**: `sync/copy`, `sync/move`
- **Jobs**: `job/list`, `job/status`, `job/stop`
- **Mounts**: `mount/listmounts`, `mount/mount`, `mount/unmount`,
  `mount/unmountall`
- **Options**: `options/get`

---

## Security

### Mitigations
- CSP restricts scripts and connections to `'self'` and localhost origins
- No credentials in JavaScript — browser handles Basic Auth natively
- All user content uses `textContent` (never `innerHTML`)
- Folder name validation blocks path traversal (`..`, control chars)
- All API errors caught and displayed via toast
- Event listeners scoped and cleaned up on route change
- File input elements cleaned up after use

### Known Limitations
- No file download — RC API has no direct download endpoint
- No OAuth flow — providers requiring OAuth need `rclone config` on CLI first
- Browser caching — `--rc-files` has no cache-busting headers; hard refresh
  (`Ctrl+Shift+R`) may be needed after code updates
- `unsafe-inline` styles in CSP — required for JS-created inline styles

---

## Trade-offs

| Decision | Benefit | Cost |
|---|---|---|
| No build step | Zero setup, instant dev | No minification, no TypeScript |
| Vanilla JS DOM | No framework dependency | More verbose than JSX/templates |
| Browser-native auth | No double-auth UX | No logout button, no token refresh |
| XHR over fetch | Reliable Basic Auth | Older API, callback-wrapped |
| 5s polling | Works with RC API | Update delay, extra requests |
| OAT vendored | No npm, single files | Manual updates |

## Code Simplification Log (2026-02-15)

### Changes Applied

1. **`js/api.js`** -- Extracted `handleXhrResponse()` helper to deduplicate XHR
   response parsing between `rc()` and `uploadFile()`. Removed dead `testAuth()`
   export (unused after login flow removal).

2. **`js/router.js`** -- Replaced manual `while (el.firstChild)` loop with
   `el.replaceChildren()` (modern DOM API, all current browsers).

3. **`js/views/explorer.js`** -- Removed dead `case "sort"` from `handlePaneClick`
   switch (sorting handled by separate delegated click listener, not data-action).
   Removed empty `default: break;`. Simplified folder name prompt with optional chaining.

4. **`js/views/remotes.js`** -- Deduplicated `renderRawConfig()` to reuse
   `createOptionInput()` instead of repeating identical DOM construction.

5. **`js/views/dashboard.js`** and **`js/views/backend.js`** -- Extracted
   `buildDefinitionList()` helper in each module to eliminate repeated `<dl>`
   construction loops with identical inline styling.

6. **`js/views/mounts.js`** -- Added click-outside-to-close for mount dialog,
   matching the pattern already used in `remotes.js` (consistency fix).

7. **`run.sh`** -- Renamed `USER`/`PASS` to `RC_USER`/`RC_PASS` to avoid
   shadowing the standard `$USER` environment variable.

### Noted but Not Changed

- **Unused API exports**: `fsInfo()`, `about()`, `cleanup()`, `getOptions()` are
  exported but never called. Kept for forward compatibility.

- **`buildDefinitionList()` exists in both `dashboard.js` and `backend.js`**: Not
  extracted to shared util because the pattern is simple and these modules share
  no other code. Extracting would add coupling for minimal benefit.

---

## License

- **OAT**: MIT License — commercial-safe
- **rclone**: MIT License — commercial-safe
- No other dependencies
