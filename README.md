# Oddform Staff Management System

A centralized, multi-client Staff Management System built as a strict TypeScript monorepo featuring:

- **Native Windows Desktop Staff Application (`apps/desktop`)** — Electron + React + Vite + Tailwind CSS, engineered to dock at the bottom-right corner of the active display (~1/6 usable screen area, taskbar-aware, DPI-aware, frameless glassmorphism window).
- **Web Administrator Portal (`apps/admin`)** — React + Vite + Tailwind CSS sharing the exact same glassmorphism design system and centralized tokens.
- **Centralized Backend API (`apps/server`)** — Node.js + Express + Socket.IO + PostgreSQL pool configuration (no local per-PC production database).
- **Shared Packages (`packages/*`)** — `@oddform/ui`, `@oddform/types`, `@oddform/validation`, and `@oddform/config`.

> **Current Stage:** Phase One — Foundation Only. UI views display clearly marked demonstration data. Business workflows, database schemas, and authentication rules are intentionally deferred to subsequent phases.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment (optional for Phase One)**
   ```bash
   copy .env.example .env
   ```
   > Server-side PostgreSQL credentials live strictly in `.env` on the backend host and are never exposed to desktop clients.

3. **Run development servers**
   ```bash
   # Run backend API (http://127.0.0.1:4000)
   npm run dev:server

   # Run web admin portal (http://localhost:5174)
   npm run dev:admin

   # Run native Windows Electron desktop app (Vite on 5173 + Electron window)
   npm run dev:desktop

   # Or run all three together
   npm run dev
   ```

4. **Validation & Builds**
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   ```

5. **Windows Installer (.exe via Electron Builder)**
   ```bash
   npm run package:desktop:win
   ```
   Output artifacts are generated in `apps/desktop/release/`.

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Master Design System & Tokens](docs/DESIGN_SYSTEM.md)
- [Agent & Contributor Guidelines](AGENTS.md)
