/**
 * @brief  Rclone RC API client. Single point for all backend communication.
 * @details When served by rclone with --rc-files, the browser handles Basic
 *          Auth via its native 401 dialog. Uses XMLHttpRequest which reliably
 *          sends cached HTTP auth credentials for same-origin requests.
 */

/**
 * Parse XHR response, resolving on success or rejecting with an error message.
 * @param {XMLHttpRequest} xhr
 * @param {string} errorPrefix - Prefix for error messages, e.g. "RC error"
 * @param {function} resolve
 * @param {function} reject
 */
function handleXhrResponse(xhr, errorPrefix, resolve, reject) {
  if (xhr.status >= 200 && xhr.status < 300) {
    try {
      resolve(JSON.parse(xhr.responseText));
    } catch {
      resolve({});
    }
  } else {
    let msg = `${errorPrefix}: ${xhr.status}`;
    try {
      const body = JSON.parse(xhr.responseText);
      if (body.error) msg = body.error;
    } catch {
      // use default message
    }
    reject(new Error(msg));
  }
}

/**
 * Execute an rclone RC command via XMLHttpRequest.
 * XHR reliably sends browser-cached Basic Auth credentials, unlike fetch()
 * which may not attach them for POST requests in some browsers.
 * @param {string} command - RC command path, e.g. "core/version"
 * @param {Record<string, unknown>} [params={}] - Command parameters
 * @returns {Promise<Record<string, unknown>>}
 */
function rc(command, params = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/${command}`, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    xhr.withCredentials = true;

    xhr.onload = () => handleXhrResponse(xhr, "RC error", resolve, reject);

    xhr.onerror = () => {
      reject(new Error("Network error: request failed"));
    };

    xhr.send(JSON.stringify(params));
  });
}

// --- Core ---

export function getVersion() {
  return rc("core/version");
}

export function getStats() {
  return rc("core/stats");
}

export function getMemStats() {
  return rc("core/memstats");
}

export function getBandwidth() {
  return rc("core/bwlimit");
}

export function setBandwidth(rate) {
  return rc("core/bwlimit", { rate });
}

// --- Config ---

export function listRemotes() {
  return rc("config/listremotes");
}

export function getProviders() {
  return rc("config/providers");
}

export function configDump() {
  return rc("config/dump");
}

export function configGet(name) {
  return rc("config/get", { name });
}

export function configCreate(name, type, parameters = {}) {
  return rc("config/create", { name, type, parameters });
}

export function configUpdate(name, parameters = {}) {
  return rc("config/update", { name, parameters });
}

export function configDelete(name) {
  return rc("config/delete", { name });
}

// --- Operations ---

export function listFiles(fs, remote = "") {
  return rc("operations/list", { fs, remote });
}

export function mkdir(fs, remote) {
  return rc("operations/mkdir", { fs, remote });
}

export function deleteFile(fs, remote) {
  return rc("operations/deletefile", { fs, remote });
}

export function purge(fs, remote) {
  return rc("operations/purge", { fs, remote });
}

export function fsInfo(fs) {
  return rc("operations/fsinfo", { fs });
}

export function about(fs) {
  return rc("operations/about", { fs });
}

export function cleanup(fs) {
  return rc("operations/cleanup", { fs });
}

// --- Sync / Copy / Move ---

export function copyFile(srcFs, srcRemote, dstFs, dstRemote) {
  return rc("operations/copyfile", {
    srcFs,
    srcRemote,
    dstFs,
    dstRemote,
    _async: true,
  });
}

export function moveFile(srcFs, srcRemote, dstFs, dstRemote) {
  return rc("operations/movefile", {
    srcFs,
    srcRemote,
    dstFs,
    dstRemote,
    _async: true,
  });
}

export function copyDir(srcFs, dstFs) {
  return rc("sync/copy", { srcFs, dstFs, _async: true });
}

export function moveDir(srcFs, dstFs) {
  return rc("sync/move", { srcFs, dstFs, _async: true });
}

// --- Jobs ---

export function listJobs() {
  return rc("job/list");
}

export function jobStatus(jobid) {
  return rc("job/status", { jobid });
}

export function stopJob(jobid) {
  return rc("job/stop", { jobid });
}

// --- Mounts ---

export function listMounts() {
  return rc("mount/listmounts");
}

export function mount(
  fs,
  mountPoint,
  mountType = "",
  vfsOpt = {},
  mountOpt = {},
) {
  return rc("mount/mount", { fs, mountPoint, mountType, vfsOpt, mountOpt });
}

export function unmount(mountPoint) {
  return rc("mount/unmount", { mountPoint });
}

export function unmountAll() {
  return rc("mount/unmountall");
}

// --- Options ---

export function getOptions() {
  return rc("options/get");
}

// --- Upload (special: multipart form) ---

export function uploadFile(fs, remote, file) {
  return new Promise((resolve, reject) => {
    const url = `/operations/uploadfile?fs=${encodeURIComponent(fs)}&remote=${encodeURIComponent(remote)}`;
    const form = new FormData();
    form.append("file0", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    xhr.withCredentials = true;

    xhr.onload = () => handleXhrResponse(xhr, "Upload error", resolve, reject);

    xhr.onerror = () => {
      reject(new Error("Network error: upload failed"));
    };

    xhr.send(form);
  });
}
