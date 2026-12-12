import { contextBridge, ipcRenderer } from 'electron';
import type {
  DesktopBridge,
  DesktopWindowAction,
  DesktopWindowState,
  ResolvedTheme,
  ThemePreference,
} from '@oddform/types';

const desktopBridge: DesktopBridge = {
  window: {
    control: (action: DesktopWindowAction) => ipcRenderer.invoke('window:control', action),
    getState: () => ipcRenderer.invoke('window:get-state'),
    onStateChange: (listener: (state: DesktopWindowState) => void) => {
      const wrapped = (_event: Electron.IpcRendererEvent, state: DesktopWindowState) => {
        listener(state);
      };
      ipcRenderer.on('window:state-changed', wrapped);
      return () => {
        ipcRenderer.removeListener('window:state-changed', wrapped);
      };
    },
  },
  theme: {
    getPreference: () => ipcRenderer.invoke('theme:get-preference'),
    setPreference: (preference: ThemePreference) =>
      ipcRenderer.invoke('theme:set-preference', preference),
    getSystemTheme: () => ipcRenderer.invoke('theme:get-system'),
    onSystemThemeChange: (listener: (theme: ResolvedTheme) => void) => {
      const wrapped = (_event: Electron.IpcRendererEvent, theme: ResolvedTheme) => {
        listener(theme);
      };
      ipcRenderer.on('theme:system-changed', wrapped);
      return () => {
        ipcRenderer.removeListener('theme:system-changed', wrapped);
      };
    },
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:get-version'),
    getPlatform: () => ipcRenderer.invoke('app:get-platform'),
  },
  files: {
    saveExcel: (defaultFilename: string, base64Content: string) =>
      ipcRenderer.invoke('files:save-excel', defaultFilename, base64Content),
  },
};

contextBridge.exposeInMainWorld('oddformDesktop', desktopBridge);
