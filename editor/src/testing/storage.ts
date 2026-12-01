import { type ValueProvider } from '@angular/core';

import { LocalStorageService } from '../app/services/persistence/local-storage.service';

/** In-memory replacement for {@link LocalStorageService}; `read()` exposes the last written value. */
export interface MemoryStorage {
  readonly provider: ValueProvider;
  read(): unknown;
  write(value: unknown): void;
}

export function memoryStorage(initial: unknown = null): MemoryStorage {
  let stored: unknown = initial;

  return {
    provider: {
      provide: LocalStorageService,
      useValue: {
        get: (): unknown => stored,
        set: (_key: string, value: unknown): void => {
          stored = value;
        },
      },
    },
    read: (): unknown => stored,
    write: (value: unknown): void => {
      stored = value;
    },
  };
}
