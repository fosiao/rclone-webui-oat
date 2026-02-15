#!/usr/bin/env bash
# @brief  Launch rclone-webui-oat with rclone serving the static UI files.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${RCLONE_WEBUI_PORT:-5572}"
RC_USER="${RCLONE_WEBUI_USER:-admin}"
RC_PASS="${RCLONE_WEBUI_PASS:-admin}"

# --- Preflight checks ---

if ! command -v rclone &>/dev/null; then
	echo "Error: rclone is not installed or not in PATH."
	echo "Install from https://rclone.org/install/"
	exit 1
fi

echo "Starting rclone-webui-oat on http://localhost:${PORT}"
echo "  User: ${RC_USER}"
echo "  Pass: ${RC_PASS}"
echo "  UI:   ${SCRIPT_DIR}"
echo ""
echo "Override defaults with environment variables:"
echo "  RCLONE_WEBUI_PORT  (default: 5572)"
echo "  RCLONE_WEBUI_USER  (default: admin)"
echo "  RCLONE_WEBUI_PASS  (default: admin)"
echo ""

# --- Open browser after a short delay ---

(
	sleep 2
	URL="http://localhost:${PORT}"
	if command -v xdg-open &>/dev/null; then
		xdg-open "${URL}" 2>/dev/null
	elif command -v open &>/dev/null; then
		open "${URL}"
	else
		echo "Open ${URL} in your browser."
	fi
) &

# --- Launch rclone ---

exec rclone rcd \
	--rc-addr ":${PORT}" \
	--rc-user "${RC_USER}" \
	--rc-pass "${RC_PASS}" \
	--rc-files "${SCRIPT_DIR}"
