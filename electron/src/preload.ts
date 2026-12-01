import { contextBridge, ipcRenderer } from 'electron';
import type { ElectronBridge } from '../../shared/electron-bridge';
import { APPLICATION_IPC } from './static/ipc-events';

contextBridge.exposeInMainWorld('platform', process.platform);
const bridge: ElectronBridge = {
  ready: (): void => ipcRenderer.send(APPLICATION_IPC.APPLICATION_READY),
  minimise: (): void => ipcRenderer.send(APPLICATION_IPC.APPLICATION_MINIMIZE),
  maximise: (): void => ipcRenderer.send(APPLICATION_IPC.APPLICATION_MAXIMIZE),
  close: (): void => ipcRenderer.send(APPLICATION_IPC.APPLICATION_CLOSE),
  openExternal: async (url: string): Promise<void> => {
    await ipcRenderer.invoke(APPLICATION_IPC.APPLICATION_OPEN_URL, url);
  },
};

contextBridge.exposeInMainWorld('electron', bridge);
