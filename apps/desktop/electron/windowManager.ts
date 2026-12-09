import { screen, type BrowserWindow, type Display } from 'electron';
import type { DesktopWindowBounds, DesktopWindowState } from '@oddform/types';

/**
 * Compact desktop workspace sizing constraints:
 * - Target: ~1/3 of usable monitor width and ~1/2 of usable monitor height (~1/6 usable area).
 * - Clamped to practical minimums/maximums to prevent clipping across DPI scales & ultrawide screens.
 * - Docked to the bottom-right corner of the active display's `workArea` (respects Windows taskbar).
 */
export const COMPACT_WINDOW_CONSTRAINTS = {
  minWidth: 380,
  minHeight: 540,
  maxCompactWidth: 520,
  maxCompactHeight: 720,
  marginPx: 16,
} as const;

export function calculateCompactBottomRightBounds(display: Display): DesktopWindowBounds {
  const { workArea, scaleFactor } = display;

  const targetWidth = Math.round(workArea.width / 3);
  const targetHeight = Math.round(workArea.height / 2);

  const maxAllowedWidth = Math.max(
    COMPACT_WINDOW_CONSTRAINTS.minWidth,
    workArea.width - COMPACT_WINDOW_CONSTRAINTS.marginPx * 2,
  );
  const maxAllowedHeight = Math.max(
    COMPACT_WINDOW_CONSTRAINTS.minHeight,
    workArea.height - COMPACT_WINDOW_CONSTRAINTS.marginPx * 2,
  );

  const width = Math.min(
    maxAllowedWidth,
    Math.max(
      COMPACT_WINDOW_CONSTRAINTS.minWidth,
      Math.min(COMPACT_WINDOW_CONSTRAINTS.maxCompactWidth, targetWidth),
    ),
  );

  const height = Math.min(
    maxAllowedHeight,
    Math.max(
      COMPACT_WINDOW_CONSTRAINTS.minHeight,
      Math.min(COMPACT_WINDOW_CONSTRAINTS.maxCompactHeight, targetHeight),
    ),
  );

  const x = Math.max(
    workArea.x + COMPACT_WINDOW_CONSTRAINTS.marginPx,
    workArea.x + workArea.width - width - COMPACT_WINDOW_CONSTRAINTS.marginPx,
  );
  const y = Math.max(
    workArea.y + COMPACT_WINDOW_CONSTRAINTS.marginPx,
    workArea.y + workArea.height - height - COMPACT_WINDOW_CONSTRAINTS.marginPx,
  );

  return {
    x,
    y,
    width,
    height,
    displayWorkArea: { ...workArea },
    scaleFactor,
  };
}

export function getTargetDisplay(win?: BrowserWindow | null): Display {
  if (win && !win.isDestroyed()) {
    return screen.getDisplayMatching(win.getBounds());
  }
  const cursorPoint = screen.getCursorScreenPoint();
  return screen.getDisplayNearestPoint(cursorPoint) ?? screen.getPrimaryDisplay();
}

export function dockWindowBottomRight(win: BrowserWindow): DesktopWindowBounds {
  if (win.isMaximized()) {
    win.unmaximize();
  }
  const display = getTargetDisplay(win);
  const bounds = calculateCompactBottomRightBounds(display);
  win.setBounds({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  });
  return bounds;
}

export function buildWindowState(win: BrowserWindow): DesktopWindowState {
  const current = win.getBounds();
  const display = getTargetDisplay(win);
  const docked = calculateCompactBottomRightBounds(display);

  const isCompactDocked =
    !win.isMaximized() &&
    Math.abs(current.x - docked.x) <= 24 &&
    Math.abs(current.y - docked.y) <= 24 &&
    Math.abs(current.width - docked.width) <= 24 &&
    Math.abs(current.height - docked.height) <= 24;

  return {
    isMaximized: win.isMaximized(),
    isMinimized: win.isMinimized(),
    isCompactDocked,
    bounds: {
      x: current.x,
      y: current.y,
      width: current.width,
      height: current.height,
      displayWorkArea: { ...display.workArea },
      scaleFactor: display.scaleFactor,
    },
  };
}
