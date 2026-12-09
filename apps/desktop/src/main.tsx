import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, type ThemeStorageAdapter } from '@oddform/ui';
import { App } from './App';
import './index.css';

const desktopBridge = window.oddformDesktop;

if (desktopBridge) {
  document.documentElement.classList.add('is-electron');
}

const themeAdapter: ThemeStorageAdapter | undefined = desktopBridge
  ? {
      getPreference: () => desktopBridge.theme.getPreference(),
      setPreference: async (pref) => {
        await desktopBridge.theme.setPreference(pref);
      },
      getSystemTheme: () => desktopBridge.theme.getSystemTheme(),
      onSystemThemeChange: (listener) => desktopBridge.theme.onSystemThemeChange(listener),
    }
  : undefined;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider adapter={themeAdapter}>
      <App />
    </ThemeProvider>
  </React.StrictMode>,
);
