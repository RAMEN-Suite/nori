import { Injectable } from '@angular/core';

/** Keeps the object URL alive long enough for the browser to start the download. */
const DOWNLOAD_URL_LIFETIME_MS: number = 1000;

const FILE_EXTENSION_PATTERN: RegExp = /\.[^.]+$/;

/** Saves exported files through the browser’s file picker or a download fallback. */
@Injectable({
  providedIn: 'root',
})
export class ExportService {
  public async exportJSON(data: unknown, fileName: string): Promise<boolean> {
    return this.exportBlob(new Blob([JSON.stringify(data, null, 4)], { type: 'application/json' }), fileName, 'JSON');
  }

  /** Returns false when saving is cancelled; other failures propagate to the caller. */
  public async exportBlob(blob: Blob, fileName: string, description: string): Promise<boolean> {
    if (this.isFileSystemAccessSupported()) {
      try {
        await this.exportWithFilePicker(blob, fileName, description);

        return true;
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return false;

        throw error;
      }
    }

    this.exportWithBlob(blob, fileName);

    return true;
  }

  private async exportWithFilePicker(blob: Blob, fileName: string, description: string): Promise<void> {
    const extension: string | undefined = FILE_EXTENSION_PATTERN.exec(fileName)?.[0];
    const handle: FileSystemFileHandle = await window.showSaveFilePicker({
      suggestedName: fileName,
      types: extension ? [{ description, accept: { [blob.type]: [extension] } }] : [],
    });

    const writable: FileSystemWritableFileStream = await handle.createWritable();

    await writable.write(blob);
    await writable.close();
  }

  private exportWithBlob(blob: Blob, fileName: string): void {
    const url: string = URL.createObjectURL(blob);

    try {
      const anchor: HTMLAnchorElement = Object.assign(document.createElement('a'), {
        href: url,
        download: fileName,
      });

      anchor.click();
    } finally {
      window.setTimeout((): void => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
    }
  }

  private isFileSystemAccessSupported(): boolean {
    return typeof window !== 'undefined' && 'showSaveFilePicker' in window;
  }
}
