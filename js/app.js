/**
 * @brief  Entry point — wires router, sidebar, and theme toggle.
 * @details Auth is handled entirely by rclone + the browser's native Basic
 *          Auth dialog. If this page loaded, the browser already has valid
 *          credentials. Go straight to the dashboard.
 */

import * as router from "./router.js";
import { render as renderDashboard } from "./views/dashboard.js";
import { render as renderExplorer } from "./views/explorer.js";
import { render as renderRemotes } from "./views/remotes.js";
import { render as renderMounts } from "./views/mounts.js";
import { render as renderBackend } from "./views/backend.js";

function init() {
  const main = document.getElementById("main-content");
  if (!main) return;

  // Register routes — no login needed, rclone handles auth at HTTP level
  router.register("/dashboard", renderDashboard);
  router.register("/explorer", renderExplorer);
  router.register("/remotes", renderRemotes);
  router.register("/mounts", renderMounts);
  router.register("/backend", renderBackend);

  // If this page loaded, the browser passed rclone's auth challenge
  router.setFallback("/dashboard");

  // Sidebar active link tracking
  window.addEventListener("hashchange", updateSidebar);

  // Theme toggle
  const themeToggle = document.getElementById("theme-toggle");
  if (themeToggle) {
    const saved = localStorage.getItem("theme");
    if (saved) {
      document.documentElement.setAttribute("data-theme", saved);
      themeToggle.textContent = saved === "dark" ? "Light" : "Dark";
    }

    themeToggle.addEventListener("click", () => {
      const current =
        document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("theme", next);
      themeToggle.textContent = next === "dark" ? "Light" : "Dark";
    });
  }

  // Sidebar toggle (mobile)
  const sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", () => {
      const layout = document.querySelector("[data-sidebar-layout]");
      if (layout) layout.toggleAttribute("data-sidebar-open");
    });
  }

  // Start router
  router.start(main);
  updateSidebar();
}

/**
 * Update sidebar active link based on current hash.
 */
function updateSidebar() {
  const hash = window.location.hash.slice(1) || "/dashboard";
  const links = document.querySelectorAll("[data-sidebar] a[href]");
  for (const link of links) {
    const href = link.getAttribute("href");
    if (href === `#${hash}`) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }

  // Hide sidebar on mobile after navigation
  const layout = document.querySelector("[data-sidebar-layout]");
  if (layout && window.innerWidth <= 768) {
    layout.removeAttribute("data-sidebar-open");
  }
}

// Initialize on DOM ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
