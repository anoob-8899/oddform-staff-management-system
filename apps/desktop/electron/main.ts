import path from 'node:path';
import { app, BrowserWindow, ipcMain, nativeTheme, screen } from 'electron';
import {
  buildWindowState,
  calculateCompactBottomRightBounds,
  COMPACT_WINDOW_CONSTRAINTS,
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
  'toggle-maximize',
  'restore-compact',
  'close',
]);

const VALID_THEME_PREFERENCES = new Set(['light', 'dark', 'system']);

function emitWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('window:state-changed', buildWindowState(mainWindow));
}

function createMainWindow(): BrowserWindow {
  const initialPreference = loadThemePreference();
  nativeTheme.themeSource = initialPreference;

  const display = getTargetDisplay(null);
  const initialBounds = calculateCompactBottomRightBounds(display);

  const win = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: COMPACT_WINDOW_CONSTRAINTS.minWidth,
    minHeight: COMPACT_WINDOW_CONSTRAINTS.minHeight,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: true,
    resizable: true,
    maximizable: true,
    minimizable: true,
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
    win.show();
    emitWindowState();
  });

  win.on('maximize', emitWindowState);
  win.on('unmaximize', emitWindowState);
  win.on('minimize', emitWindowState);
  win.on('restore', emitWindowState);
  win.on('resized', emitWindowState);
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
      case 'toggle-maximize':
        if (mainWindow.isMaximized()) {
          mainWindow.unmaximize();
        } else {
          mainWindow.maximize();
        }
        break;
      case 'restore-compact':
        dockWindowBottomRight(mainWindow);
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
      const bounds = calculateCompactBottomRightBounds(display);
      return {
        isMaximized: false,
        isMinimized: false,
        isCompactDocked: true,
        bounds,
      };
    }
    return buildWindowState(mainWindow);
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
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized()) return;
    const state = buildWindowState(mainWindow);
    if (state.isCompactDocked) {
      dockWindowBottomRight(mainWindow);
      emitWindowState();
    }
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
