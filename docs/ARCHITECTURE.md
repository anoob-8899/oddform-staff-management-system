# System Architecture — Phase One Foundation

## Centralized Multi-Client Topology

```
┌────────────────────────────┐      HTTPS / WSS      ┌────────────────────────────────┐
│  Staff PC #1..N (Windows)  │ ────────────────────▶ │  Centralized Backend Server    │
│  Electron Desktop App      │ ◀── Socket.IO Sync ── │  Node.js + Express + Socket.IO │
└────────────────────────────┘                       └───────────────┬────────────────┘
                                                                     │
┌────────────────────────────┐      HTTPS / WSS                      │ pg Pool (Server-side only)
│  Web Administrator Portal  │ ────────────────────▶                 ▼
│  React + Vite              │                       ┌────────────────────────────────┐
└────────────────────────────┘                       │  Centralized PostgreSQL DB     │
                                                     │  (Schemas deferred to Phase 2) │
                                                     └────────────────────────────────┘
```

## Native Desktop Window Positioning (`apps/desktop/electron/windowManager.ts`)

- Queries Electron's `screen.getDisplayNearestPoint(screen.getCursorScreenPoint())` (multi-monitor aware).
- Computes target dimensions from `display.workArea` (automatically excludes the Windows taskbar and respects Windows DPI scaling):
  - `targetWidth = round(workArea.width / 3)`
  - `targetHeight = round(workArea.height / 2)`
  - Clamped to `[380..520]` px wide and `[540..720]` px tall (further bounded by available work area).
  - Positioned at the bottom-right corner with a `16px` margin.
- Re-docks gracefully on `display-metrics-changed` and `display-removed` when in compact docked mode.

## Security Foundation

- **Electron Renderer Isolation**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, blocked `setWindowOpenHandler`, restricted `will-navigate`.
- **Server Hardening**: `helmet`, strict CORS origin whitelist, `express.json({ limit: '1mb' })`, Zod env & body validation, centralized error handler, structured JSON logging, and RBAC middleware scaffold (`requireRoles`).
- **Credential Isolation**: PostgreSQL credentials are read exclusively by `apps/server` via environment variables and are never bundled into `apps/desktop` or `apps/admin`.
