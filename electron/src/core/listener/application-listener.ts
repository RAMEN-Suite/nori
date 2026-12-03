import { app, ipcMain, shell, type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';

import { APPLICATION_IPC } from '../../static/ipc-events';
import { type Application } from '../application';

/** Validates editor IPC requests and dispatches desktop window and external-link actions. */
export class ApplicationListener {
  private readonly application: Pick<Application, 'getWindow' | 'showWindow'>;

  public constructor(application: Pick<Application, 'getWindow' | 'showWindow'>) {
    this.application = application;
  }

  public listen(): void {
    ipcMain.on(APPLICATION_IPC.APPLICATION_READY, (event: IpcMainEvent): void => {
      if (this.isEditorSender(event)) this.application.showWindow();
    });
    ipcMain.on(APPLICATION_IPC.APPLICATION_CLOSE, (event: IpcMainEvent): void => {
      if (this.isEditorSender(event)) app.quit();
    });
    ipcMain.on(APPLICATION_IPC.APPLICATION_MINIMIZE, (event: IpcMainEvent): void => {
      if (this.isEditorSender(event)) this.application.getWindow()?.minimize();
    });
    ipcMain.on(APPLICATION_IPC.APPLICATION_MAXIMIZE, (event: IpcMainEvent): void => {
      const window: BrowserWindow | null = this.application.getWindow();

      if (!window || !this.isEditorSender(event)) return;

      if (window.isMaximized()) window.unmaximize();
      else window.maximize();
    });
    ipcMain.handle(APPLICATION_IPC.APPLICATION_OPEN_URL, async (event: IpcMainInvokeEvent, url: unknown): Promise<void> => {
      if (!this.isEditorSender(event)) throw new Error('Unknown desktop sender.');

      if (typeof url !== 'string' || !URL.canParse(url)) throw new Error('Invalid external URL.');

      const parsed: URL = new URL(url);

      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Only web links can be opened.');

      await shell.openExternal(parsed.href);
    });
  }

  private isEditorSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
    const window: BrowserWindow | null = this.application.getWindow();

    return !!window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame;
  }
}
