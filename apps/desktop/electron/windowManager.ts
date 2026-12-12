import { screen, type BrowserWindow, type Display } from 'electron';
import type { DesktopWindowBounds, DesktopWindowState } from '@oddform/types';

/**
 * Compact desktop workspace sizing constraints:
 * - Target: ~1/3 of usable monitor width and ~1/2 of usable monitor height (~1/6 usable area).
 * - Respects Windows taskbar, monitor resolution, and DPI scaling via `display.workArea`.
 * - Locked against accidental resizing or maximizing into a large window.
 * - Docked to the bottom-right corner of the display's `workArea`.
 */
export const COMPACT_WINDOW_CONSTRAINTS = {
  widthRatio: 1 / 3,
  heightRatio: 1 / 2,
  minWidth: 360,
  minHeight: 340,
  maxCompactWidth: 720,
  maxCompactHeight: 680,
  marginPx: 14,
} as const;

export function calculateCompactBottomRightBounds(
  display: Display,
  horizontalSlot = 0,
): DesktopWindowBounds {
  const { workArea, scaleFactor } = display;

  const targetWidth = Math.round(workArea.width * COMPACT_WINDOW_CONSTRAINTS.widthRatio);
  const targetHeight = Math.round(workArea.height * COMPACT_WINDOW_CONSTRAINTS.heightRatio);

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

  const slotOffset = Math.max(0, horizontalSlot) * (width + COMPACT_WINDOW_CONSTRAINTS.marginPx);
  const x = Math.max(
    workArea.x + COMPACT_WINDOW_CONSTRAINTS.marginPx,
    workArea.x + workArea.width - width - COMPACT_WINDOW_CONSTRAINTS.marginPx - slotOffset,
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
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

export function dockWindowBottomRight(
  win: BrowserWindow,
  horizontalSlot = 0,
): DesktopWindowBounds {
  if (win.isMaximized()) {
    win.unmaximize();
  }
  const display = getTargetDisplay(win);
  const bounds = calculateCompactBottomRightBounds(display, horizontalSlot);

  const wasResizable = win.isResizable();
  if (!wasResizable) {
    win.setResizable(true);
  }
  win.setMinimumSize(bounds.width, bounds.height);
  win.setMaximumSize(bounds.width, bounds.height);
  win.setBounds(
    {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    },
    false,
  );
  if (!wasResizable) {
    win.setResizable(false);
  }

  return bounds;
}

export function buildWindowState(win: BrowserWindow, horizontalSlot = 0): DesktopWindowState {
  const current = win.getBounds();
  const display = getTargetDisplay(win);
  const docked = calculateCompactBottomRightBounds(display, horizontalSlot);

  const isCompactDocked =
    !win.isMaximized() &&
    Math.abs(current.x - docked.x) <= 24 &&
    Math.abs(current.y - docked.y) <= 24 &&
    Math.abs(current.width - docked.width) <= 24 &&
    Math.abs(current.height - docked.height) <= 24;

  return {
    isMaximized: false,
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
