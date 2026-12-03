import { BrowserWindow, type IpcMainEvent } from 'electron';

import { beforeEach, expect, it, vi } from 'vitest';

import { APPLICATION_IPC } from '../../static/ipc-events';
import { ApplicationListener } from './application-listener';

type SenderEvent = Pick<IpcMainEvent, 'sender' | 'senderFrame'>;
type Handler = (event: SenderEvent) => void;
type InvokeHandler = (event: SenderEvent, url: unknown) => Promise<void>;
const ipc: {
  events: Map<string, Handler>;
  invokes: Map<string, InvokeHandler>;
  quit: ReturnType<typeof vi.fn<() => void>>;
  external: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>;
} = vi.hoisted(
  (): {
    events: Map<string, Handler>;
    invokes: Map<string, InvokeHandler>;
    quit: ReturnType<typeof vi.fn<() => void>>;
    external: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>;
  } => ({ events: new Map(), invokes: new Map(), quit: vi.fn<() => void>(), external: vi.fn<(url: string) => Promise<void>>() }),
);

vi.mock('electron', (): object => ({
  app: { quit: ipc.quit },
  shell: { openExternal: ipc.external },
  ipcMain: {
    on: (name: string, handler: Handler): void => {
      ipc.events.set(name, handler);
    },
    handle: (name: string, handler: InvokeHandler): void => {
      ipc.invokes.set(name, handler);
    },
  },
  BrowserWindow: class {
    public readonly webContents: { mainFrame: object } = { mainFrame: {} };
    private maximized: boolean = false;
    public readonly minimize: () => void = vi.fn<() => void>();
    public isMaximized(): boolean {
      return this.maximized;
    }
    public maximize(): void {
      this.maximized = true;
    }
    public unmaximize(): void {
      this.maximized = false;
    }
  },
}));

let window: BrowserWindow;
const ready: ReturnType<typeof vi.fn<() => void>> = vi.fn<() => void>();

beforeEach((): void => {
  vi.clearAllMocks();
  ipc.events.clear();
  ipc.invokes.clear();
  ipc.external.mockResolvedValue(undefined);
  window = new BrowserWindow({ show: false });
  new ApplicationListener({ getWindow: (): BrowserWindow => window, showWindow: ready }).listen();
});

function sender(window: BrowserWindow): SenderEvent {
  return { sender: window.webContents, senderFrame: window.webContents.mainFrame };
}
function dispatch(name: string, event: SenderEvent): void {
  const handler: Handler | undefined = ipc.events.get(name);

  if (!handler) throw new Error('Missing IPC handler: ' + name);

  handler(event);
}
async function open(url: unknown, event: SenderEvent): Promise<void> {
  const handler: InvokeHandler | undefined = ipc.invokes.get(APPLICATION_IPC.APPLICATION_OPEN_URL);

  if (!handler) throw new Error('Missing external-link handler.');

  await handler(event, url);
}

it('accepts window actions only from the editor main frame', (): void => {
  const other: BrowserWindow = new BrowserWindow({ show: false });

  for (const name of [
    APPLICATION_IPC.APPLICATION_READY,
    APPLICATION_IPC.APPLICATION_CLOSE,
    APPLICATION_IPC.APPLICATION_MINIMIZE,
    APPLICATION_IPC.APPLICATION_MAXIMIZE,
  ])
    dispatch(name, sender(other));

  dispatch(APPLICATION_IPC.APPLICATION_READY, { sender: window.webContents, senderFrame: other.webContents.mainFrame });

  expect(ready).not.toHaveBeenCalled();
  expect(ipc.quit).not.toHaveBeenCalled();
  expect(window.minimize).not.toHaveBeenCalled();
  expect(window.isMaximized()).toBe(false);

  dispatch(APPLICATION_IPC.APPLICATION_READY, sender(window));
  dispatch(APPLICATION_IPC.APPLICATION_MINIMIZE, sender(window));
  dispatch(APPLICATION_IPC.APPLICATION_MAXIMIZE, sender(window));

  expect(ready).toHaveBeenCalledOnce();
  expect(window.minimize).toHaveBeenCalledOnce();
  expect(window.isMaximized()).toBe(true);

  dispatch(APPLICATION_IPC.APPLICATION_MAXIMIZE, sender(window));
  dispatch(APPLICATION_IPC.APPLICATION_CLOSE, sender(window));

  expect(window.isMaximized()).toBe(false);
  expect(ipc.quit).toHaveBeenCalledOnce();
});

it.each(['https://ramen-schema.org/', 'http://example.org/'])(
  'opens a trusted web URL %s through the operating system',
  async (url: string): Promise<void> => {
    await open(url, sender(window));

    expect(ipc.external).toHaveBeenCalledExactlyOnceWith(url);
  },
);

it.each(['file:///etc/passwd', 'javascript:alert(1)', 'not a URL', null])(
  'rejects invalid external input %s without opening anything',
  async (url: unknown): Promise<void> => {
    await expect(open(url, sender(window))).rejects.toThrow();
    expect(ipc.external).not.toHaveBeenCalled();
  },
);

it('rejects an external URL from another window', async (): Promise<void> => {
  await expect(open('https://ramen-schema.org/', sender(new BrowserWindow({ show: false })))).rejects.toThrow(
    'Unknown desktop sender.',
  );
  expect(ipc.external).not.toHaveBeenCalled();
});
