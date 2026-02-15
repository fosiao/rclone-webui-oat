/**
 * @brief  Hash-based SPA router for view switching.
 */

/** @type {Map<string, Function>} */
const routes = new Map();

/** @type {string} */
let fallback = "/dashboard";

/** @type {Function|null} */
let currentCleanup = null;

/**
 * Register a route handler.
 * @param {string} path - Hash path without '#', e.g. "/dashboard"
 * @param {Function} handler - Called with the container element
 */
export function register(path, handler) {
  routes.set(path, handler);
}

/**
 * Navigate to a hash route.
 * @param {string} path
 */
export function navigate(path) {
  window.location.hash = path;
}

/**
 * Set the fallback route for unknown paths.
 * @param {string} path
 */
export function setFallback(path) {
  fallback = path;
}

/**
 * Remove all child nodes from an element.
 * @param {HTMLElement} el
 */
function clearElement(el) {
  el.replaceChildren();
}

/**
 * Start the router, listen for hash changes, and render initial route.
 * @param {HTMLElement} container - The element to render views into
 */
export function start(container) {
  const handle = () => {
    const hash = window.location.hash.slice(1) || fallback;
    const handler = routes.get(hash);
    if (handler) {
      // Run cleanup from previous view before clearing
      if (currentCleanup) {
        currentCleanup();
        currentCleanup = null;
      }
      clearElement(container);
      handler(container);
      // Capture cleanup registered by the new view
      if (container._cleanup) {
        currentCleanup = container._cleanup;
        container._cleanup = null;
      }
    } else if (hash !== fallback) {
      navigate(fallback);
    } else {
      console.error("Fallback route not registered:", fallback);
    }
  };

  window.addEventListener("hashchange", handle);
  handle();
}
