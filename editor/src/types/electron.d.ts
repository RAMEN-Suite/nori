import type { ElectronBridge } from '../../../shared/electron-bridge';

export type { ElectronBridge as Electron } from '../../../shared/electron-bridge';

declare global {
  interface Window {
    electron?: ElectronBridge;
    platform?: string;
  }
}
