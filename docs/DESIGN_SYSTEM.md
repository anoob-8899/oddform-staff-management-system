# Master Design System

All visual tokens are centralized in `packages/config/tokens.json` and `packages/ui/src/styles/tokens.css`.

## Color Tokens

| Design Element | Light Mode (Silver Frosted Glass) | Dark Mode (Graphite Smoked Glass) |
|---|---|---|
| Outer background | `#C8CBCD` | `#101216` |
| Main application surface | `#DCDDE1` | `#202329` |
| Primary glass cards | `#E8E9ED` | `#292D34` |
| Secondary glass cards | `#E1E2E6` | `#2C3038` |
| Glass borders | `#FFFFFF` | `#454A54` |
| Primary typography | `#101214` | `#F2F3F5` |
| Secondary typography | `#62666C` | `#A5AAB3` |
| Secondary button border | `#53565A` | `#737985` |
| Primary gradient start | `#2989F8` | `#2989F8` |
| Primary gradient end | `#7655F6` | `#7655F6` |
| Dividers | `#C7C9CD` | `#3C4149` |

## Theme Management

- Supports **Light**, **Dark**, and **System Default** (live OS theme tracking).
- Persisted via Electron `userData/preferences.json` (desktop) and `localStorage` (web & instant hydration).
- Startup flash prevented via synchronous pre-paint `<script>` in `index.html` and Electron `initialTheme` query parameter.
- Switching themes updates `data-theme` on `<html>` without unmounting React state, timers, or forms.
