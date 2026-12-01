import { Injectable } from '@angular/core';

/** Stores JSON preferences in localStorage and handles invalid data and failed writes. */
@Injectable({
  providedIn: 'root',
})
export class LocalStorageService {
  public get(key: string, legacyKey?: string): unknown {
    try {
      const raw: string | null = localStorage.getItem(key);

      if (raw !== null) return JSON.parse(raw);

      return legacyKey ? this.migrate(key, legacyKey) : null;
    } catch (error: unknown) {
      console.warn(`[LocalStorage] Failed to read key "${key}".`, error);

      return null;
    }
  }

  public set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error: unknown) {
      console.error(`[LocalStorage] Failed to set key "${key}".`, error);
    }
  }

  private migrate(key: string, legacyKey: string): unknown {
    const raw: string | null = localStorage.getItem(legacyKey);

    if (raw === null) return null;

    const value: unknown = JSON.parse(raw);

    try {
      localStorage.setItem(key, raw);
    } catch (error: unknown) {
      console.warn(`[LocalStorage] Failed to migrate key "${legacyKey}" to "${key}".`, error);
    }

    return value;
  }
}
