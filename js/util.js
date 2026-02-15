/**
 * @brief  Utility functions for formatting, notifications, and throttling.
 */

/**
 * Format byte count to human-readable string.
 * @param {number} bytes
 * @param {number} [decimals=1]
 * @returns {string}
 */
export function formatBytes(bytes, decimals = 1) {
  if (bytes === 0 || bytes == null) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.floor(Math.log(Math.abs(bytes)) / Math.log(k));
  const value = bytes / k ** i;
  return `${value.toFixed(decimals)} ${sizes[i]}`;
}

/**
 * Format ISO date string or Unix timestamp to locale string.
 * @param {string|number} date
 * @returns {string}
 */
export function formatDate(date) {
  if (!date) return "-";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleString();
}

/**
 * Debounce a function call.
 * @param {Function} fn
 * @param {number} ms
 * @returns {Function}
 */
export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/**
 * Format transfer speed to human-readable string.
 * @param {number} bytesPerSec
 * @returns {string}
 */
export function formatSpeed(bytesPerSec) {
  return `${formatBytes(bytesPerSec)}/s`;
}

/**
 * Show a toast notification if oat is loaded, otherwise log to console.
 * @param {string} message
 * @param {string} title
 * @param {string} variant - "success", "danger", "warning", "info"
 */
export function showToast(message, title, variant) {
  if (typeof ot !== "undefined") {
    ot.toast(message, title, { variant, placement: "bottom-right" });
  } else {
    console.warn(`[${variant}] ${title}: ${message}`);
  }
}

/**
 * Format duration in seconds to human-readable string.
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return "-";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
