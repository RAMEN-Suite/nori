import { expect, it } from 'vitest';

import { isShortcutEventBlocked } from './event-guard';

it.each([
  'input',
  'textarea',
  '[contenteditable]',
  '[role="combobox"]',
  '[role="spinbutton"]',
  '[role="menu"]',
  '[role="tablist"]',
])('keeps shortcuts out of %s', (selector: string): void => {
  const target: HTMLElement = document.createElement(selector.startsWith('[') ? 'div' : selector);

  if (selector.startsWith('[')) {
    const [name, value]: string[] = selector.slice(1, -1).split('=');

    target.setAttribute(name ?? '', value?.replaceAll('"', '') ?? 'true');
  }

  const event: KeyboardEvent = new KeyboardEvent('keydown', { key: 'f', bubbles: true });
  let blocked: boolean = false;

  target.addEventListener('keydown', (received: KeyboardEvent): void => {
    blocked = isShortcutEventBlocked(received);
  });
  target.dispatchEvent(event);

  expect(blocked).toBe(true);
});

it('ignores consumed, repeated and composing events', (): void => {
  const consumed: KeyboardEvent = new KeyboardEvent('keydown', { key: 'f', cancelable: true });

  consumed.preventDefault();

  expect(isShortcutEventBlocked(consumed)).toBe(true);
  expect(isShortcutEventBlocked(new KeyboardEvent('keydown', { key: 'f', repeat: true }))).toBe(true);
  expect(isShortcutEventBlocked(new KeyboardEvent('keydown', { key: 'f', isComposing: true }))).toBe(true);
  expect(isShortcutEventBlocked(new KeyboardEvent('keydown', { key: 'f' }))).toBe(false);
});
