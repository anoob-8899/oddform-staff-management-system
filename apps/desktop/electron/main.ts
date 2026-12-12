import fs from 'node:fs/promises';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, screen } from 'electron';
import {
  buildWindowState,
  calculateCompactBottomRightBounds,
  dockWindowBottomRight,
  getTargetDisplay,
} from './windowManager';
import {
  getResolvedSystemTheme,
  loadThemePreference,
  saveThemePreference,
} from './themeStore';

let mainWindow: BrowserWindow | null = null;

const VALID_WINDOW_ACTIONS = new Set([
  'minimize',
  'restore-compact',
  'close',
]);

const VALID_THEME_PREFERENCES = new Set(['light', 'dark', 'system']);

function emitWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('window:state-changed', buildWindowState(mainWindow, HORIZONTAL_SLOT));
}

function parseHorizontalSlot(): number {
  const instanceArg = process.argv.find((arg) => arg.startsWith('--instance='));
  if (instanceArg) {
    const value = instanceArg.slice('--instance='.length).trim().toLowerCase();
    if (value === 'staff02' || value === '2' || value === 'secondary') {
      return 1;
    }
  }
  return 0;
}

const HORIZONTAL_SLOT = parseHorizontalSlot();

function createMainWindow(): BrowserWindow {
  const initialPreference = loadThemePreference();
  nativeTheme.themeSource = initialPreference;

  const display = getTargetDisplay(null);
  const initialBounds = calculateCompactBottomRightBounds(display, HORIZONTAL_SLOT);

  const win = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: initialBounds.width,
    minHeight: initialBounds.height,
    maxWidth: initialBounds.width,
    maxHeight: initialBounds.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    minimizable: true,
    closable: true,
    alwaysOnTop: false,
    show: false,
    title: 'Oddform Staff Workspace',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Prevent arbitrary new windows or untrusted external navigation
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const isAllowedDev = Boolean(devUrl && targetUrl.startsWith(devUrl));
    const isLocalFile = targetUrl.startsWith('file://');
    if (!isAllowedDev && !isLocalFile) {
      event.preventDefault();
    }
  });

  win.once('ready-to-show', () => {
    dockWindowBottomRight(win, HORIZONTAL_SLOT);
    win.show();
    emitWindowState();
  });

  // Guard against any OS-level attempt to resize or maximize the compact window
  win.on('will-resize', (event) => {
    event.preventDefault();
  });
  win.on('maximize', () => {
    dockWindowBottomRight(win, HORIZONTAL_SLOT);
    emitWindowState();
  });
  win.on('minimize', emitWindowState);
  win.on('restore', emitWindowState);
  win.on('moved', emitWindowState);

  const initialResolved = getResolvedSystemTheme();
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;

  if (devServerUrl) {
    const url = new URL(devServerUrl);
    url.searchParams.set('initialTheme', initialResolved);
    void win.loadURL(url.toString());
  } else {
    void win.loadFile(path.join(__dirname, '../dist/index.html'), {
      query: { initialTheme: initialResolved },
    });
  }

  return win;
}

function registerIpcHandlers(): void {
  ipcMain.handle('window:control', (_event, rawAction: unknown) => {
    if (typeof rawAction !== 'string' || !VALID_WINDOW_ACTIONS.has(rawAction)) {
      throw new Error('Invalid window control action');
    }
    if (!mainWindow || mainWindow.isDestroyed()) return;

    switch (rawAction) {
      case 'minimize':
        mainWindow.minimize();
        break;
      case 'restore-compact':
        dockWindowBottomRight(mainWindow, HORIZONTAL_SLOT);
        emitWindowState();
        break;
      case 'close':
        mainWindow.close();
        break;
    }
  });

  ipcMain.handle('window:get-state', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      const display = screen.getPrimaryDisplay();
      const bounds = calculateCompactBottomRightBounds(display, HORIZONTAL_SLOT);
      return {
        isMaximized: false,
        isMinimized: false,
        isCompactDocked: true,
        bounds,
      };
    }
    return buildWindowState(mainWindow, HORIZONTAL_SLOT);
  });

  ipcMain.handle('theme:get-preference', () => loadThemePreference());

  ipcMain.handle('theme:set-preference', (_event, rawPreference: unknown) => {
    if (typeof rawPreference !== 'string' || !VALID_THEME_PREFERENCES.has(rawPreference)) {
      throw new Error('Invalid theme preference');
    }
    return saveThemePreference(rawPreference as 'light' | 'dark' | 'system');
  });

  ipcMain.handle('theme:get-system', () => getResolvedSystemTheme());

  ipcMain.handle('app:get-version', () => app.getVersion());
  ipcMain.handle('app:get-platform', () => process.platform);

  ipcMain.handle(
    'files:save-excel',
    async (_event, rawFilename: unknown, rawBase64: unknown) => {
      if (typeof rawFilename !== 'string' || typeof rawBase64 !== 'string') {
        throw new Error('Invalid Excel export payload');
      }
      // Enforce safe basename and .xlsx extension only
      const safeBase = path
        .basename(rawFilename)
        .replace(/[^a-zA-Z0-9._-]/g, '_');
      const finalName = safeBase.toLowerCase().endsWith('.xlsx')
        ? safeBase
        : `${safeBase}.xlsx`;

      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 20 * 1024 * 1024) {
        throw new Error('Excel file size is out of allowed bounds');
      }

      const defaultPath = path.join(app.getPath('downloads'), finalName);
      const result = mainWindow
        ? await dialog.showSaveDialog(mainWindow, {
            title: 'Save Oddform Excel Report',
            defaultPath,
            filters: [{ name: 'Microsoft Excel Workbook', extensions: ['xlsx'] }],
          })
        : await dialog.showSaveDialog({
            title: 'Save Oddform Excel Report',
            defaultPath,
            filters: [{ name: 'Microsoft Excel Workbook', extensions: ['xlsx'] }],
          });

      if (result.canceled || !result.filePath) {
        return { saved: false, canceled: true };
      }

      await fs.writeFile(result.filePath, buffer);
      return { saved: true, filePath: result.filePath };
    },
  );
}

app.whenReady().then(() => {
  registerIpcHandlers();
  mainWindow = createMainWindow();

  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('theme:system-changed', getResolvedSystemTheme());
    }
  });

  const handleDisplayChange = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    dockWindowBottomRight(mainWindow, HORIZONTAL_SLOT);
    emitWindowState();
  };

  screen.on('display-metrics-changed', handleDisplayChange);
  screen.on('display-removed', handleDisplayChange);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
