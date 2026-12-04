import { vi } from 'vitest';

type ElementType<T extends Element> = abstract new (...args: never[]) => T;

/** Returns the first element matching `selector` and checks its type, or fails the test with a readable message. */
export function requireElement<T extends Element>(host: ParentNode, selector: string, type: ElementType<T>): T {
  const element: Element | null = host.querySelector(selector);

  if (!(element instanceof type)) throw new Error(`Missing ${type.name}: ${selector}`);

  return element;
}

/** Sets a text control's value and notifies Angular forms like a user edit would. */
export function typeInto(host: ParentNode, selector: string, value: string): void {
  const element: Element | null = host.querySelector(selector);

  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement))
    throw new Error('Missing text control: ' + selector);

  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Replaces `ResizeObserver`, which jsdom lacks. Pass `onCreate` to receive a function that simulates a resize.
 * Call `vi.unstubAllGlobals()` in `afterEach`.
 */
export function stubResizeObserver(onCreate?: (notify: () => void) => void): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      public readonly observe: () => void = vi.fn<() => void>();
      public readonly unobserve: () => void = vi.fn<() => void>();
      public readonly disconnect: () => void = vi.fn<() => void>();

      public constructor(callback: ResizeObserverCallback) {
        onCreate?.((): void => callback([], this));
      }
    },
  );
}

/** Narrows Angular’s untyped native element at the test boundary. */
export function fixtureHost(fixture: { readonly nativeElement: unknown }): HTMLElement {
  const element: unknown = fixture.nativeElement;

  if (!(element instanceof HTMLElement)) throw new Error('Expected an HTML component host.');

  return element;
}

/** Replaces the native modal methods jsdom lacks. Call `restoreNativeDialog()` in `afterEach`. */
export function stubNativeDialog(): void {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement): void {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement): void {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
}

export function restoreNativeDialog(): void {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
}
