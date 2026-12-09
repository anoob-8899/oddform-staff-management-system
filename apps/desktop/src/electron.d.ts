import type { DesktopBridge } from '@oddform/types';

declare global {
  interface Window {
    oddformDesktop?: DesktopBridge;
  }
}

export {};
