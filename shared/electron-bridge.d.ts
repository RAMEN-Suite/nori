/** Actions exposed by the sandboxed desktop preload to the editor. */
export interface ElectronBridge {
  ready(): void;
  minimise(): void;
  maximise(): void;
  close(): void;
  openExternal(url: string): Promise<void>;
}
