@echo off
REM @brief  Launch rclone-webui-oat with rclone serving the static UI files.

setlocal

set "SCRIPT_DIR=%~dp0"
if not defined RCLONE_WEBUI_PORT set "RCLONE_WEBUI_PORT=5572"
if not defined RCLONE_WEBUI_USER set "RCLONE_WEBUI_USER=admin"
if not defined RCLONE_WEBUI_PASS set "RCLONE_WEBUI_PASS=admin"

REM --- Preflight checks ---

where rclone >nul 2>nul
if %errorlevel% neq 0 (
    echo Error: rclone is not installed or not in PATH.
    echo Install from https://rclone.org/install/
    exit /b 1
)

echo Starting rclone-webui-oat on http://localhost:%RCLONE_WEBUI_PORT%
echo   User: %RCLONE_WEBUI_USER%
echo   Pass: %RCLONE_WEBUI_PASS%
echo   UI:   %SCRIPT_DIR%
echo.
echo Override defaults with environment variables:
echo   RCLONE_WEBUI_PORT  (default: 5572)
echo   RCLONE_WEBUI_USER  (default: admin)
echo   RCLONE_WEBUI_PASS  (default: admin)
echo.

REM --- Open browser ---

start "" "http://localhost:%RCLONE_WEBUI_PORT%"

REM --- Launch rclone ---

rclone rcd ^
    --rc-addr ":%RCLONE_WEBUI_PORT%" ^
    --rc-user "%RCLONE_WEBUI_USER%" ^
    --rc-pass "%RCLONE_WEBUI_PASS%" ^
    --rc-files "%SCRIPT_DIR%"
