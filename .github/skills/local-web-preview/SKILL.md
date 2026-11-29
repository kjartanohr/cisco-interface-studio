---
name: local-web-preview
description: "Launch, verify, and manage a loopback-only local HTTP web server and browser preview for interactive frontend development and testing."
---

# Local Web Preview & Server Management

## When to Activate

Use this skill whenever setting up the workshop environment locally or verifying UI changes in a real browser.

## Security Baseline

1. **Loopback-Only Binding (`127.0.0.1`)**: Always bind local HTTP servers to `127.0.0.1` (never `0.0.0.0` or wildcard interfaces) so the workspace is not exposed on shared conference/workshop Wi-Fi networks.
2. **Project Root Scope**: Serve only from the cloned repository directory (`cisco-interface-studio`), never from a parent user home directory.

## Launching the Local Server

Choose a free high port (default `8088`; fallback `8089`, `8090`, or `3000` if busy):

### Option A — Python Built-in HTTP Server (Cross-Platform)
```bash
python -m http.server 8088 --bind 127.0.0.1
```
*(Use `python3` on macOS/Linux if `python` is not mapped.)*

### Option B — Node.js Fallback (if Python is unavailable)
```bash
npx --yes serve -l tcp://127.0.0.1:8088 .
```

### Option C — Built-in Local Web Server MCP Tool (if available)
If your environment exposes a `local-web-server` MCP tool, call `start_web_server` with `host="127.0.0.1"` and `root_path` set to the repository root.

## Checking Port Collisions

If port `8088` is already in use:

- **Windows (PowerShell):**
  ```powershell
  Get-NetTCPConnection -LocalPort 8088 -State Listen -ErrorAction SilentlyContinue
  ```
- **macOS / Linux:**
  ```bash
  lsof -iTCP:8088 -sTCP:LISTEN
  ```

Pick the next available port rather than killing unknown processes.

## Verifying Readiness & Opening the Browser

1. **Verify `HTTP 200` before opening the browser:**
   ```bash
   curl -sI http://127.0.0.1:8088/index.html
   ```
2. **Open the browser automatically so the user can interact immediately:**
   - **Built-in Agent Browser / Canvas**: Open `http://127.0.0.1:8088` in the side panel if supported.
   - **Windows (PowerShell):** `Start-Process "http://127.0.0.1:8088"`
   - **macOS:** `open "http://127.0.0.1:8088"`
   - **Linux:** `xdg-open "http://127.0.0.1:8088"`
