import { InjectionToken, signal, type Signal } from '@angular/core';

/** Nested dialogs wait until their containing frame has opened and been positioned. */
export const DIALOG_FRAME_READY: InjectionToken<Signal<boolean>> = new InjectionToken<Signal<boolean>>('Dialog frame ready', {
  providedIn: 'root',
  factory: (): Signal<boolean> => signal(true),
});
