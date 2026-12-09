# AGENTS.md — Oddform Staff Management System

## Project Scope & Architectural Rules

1. **Monorepo Boundaries**
   - `apps/desktop`: Native Windows Electron + React staff workspace. Must NEVER contain database credentials or direct PostgreSQL connections.
   - `apps/admin`: React web administrator portal. Must share the exact visual design language from `@oddform/ui`.
   - `apps/server`: Centralized Node.js + Express + Socket.IO + PostgreSQL API. Single source of truth for all connected staff PCs and admin portals.
   - `packages/ui`: Centralized glassmorphism design system, theme provider, and CSS tokens.
   - `packages/types`: Shared TypeScript contracts.
   - `packages/validation`: Shared Zod schemas.
   - `packages/config`: Shared TypeScript configs and `tokens.json`.

2. **Visual Design Authority**
   - Light Mode: Silver Frosted Glass (`#C8CBCD` outer, `#DCDDE1` surface, `#E8E9ED` primary card, `#E1E2E6` secondary card, `#FFFFFF` illuminated glass border, `#101214` primary text, `#62666C` secondary text).
   - Dark Mode: Graphite Smoked Glass (`#101216` outer, `#202329` surface, `#292D34` primary card, `#2C3038` secondary card, `#454A54` glass border, `#F2F3F5` primary text, `#A5AAB3` secondary text).
   - Primary action gradient: `#2989F8` → `#7655F6` pill buttons.
   - Avoid generic dashboards, neon glows, heavy black shadows, emojis as icons, or hardcoded scattered colors.

3. **Electron Security Non-Negotiables**
   - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
   - Expose only minimal, validated IPC bridges via `preload.ts`.
   - Validate all IPC inputs on the main process.

4. **Business Logic Guardrails**
   - Do not invent unconfirmed business rules, database schemas, attendance policies, or permissions.
   - Clearly label demonstration preview data.
