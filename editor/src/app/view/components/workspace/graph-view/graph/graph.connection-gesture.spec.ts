import { signal, type WritableSignal } from '@angular/core';

import { afterEach, expect, it, vi } from 'vitest';

import { GraphConnectionGesture } from './graph.connection-gesture';
import { type PositionedNode } from './graph.types';

// Keep the expected user-visible delay independent of the implementation constant.
const EXPECTED_CLICK_WINDOW_MS: number = 350;

const node: PositionedNode = {
  id: 'target',
  kind: 'Node',
  label: 'Target',
  superType: 'Entity',
  baseName: 'Entity',
  modelName: 'Model',
  x: 0,
  y: 0,
};

function gesture(): {
  controller: GraphConnectionGesture;
  source: WritableSignal<string | null>;
  connect: ReturnType<typeof vi.fn<(from: string, to: string) => Promise<void>>>;
} {
  const source: WritableSignal<string | null> = signal('source');
  const connect: ReturnType<typeof vi.fn<(from: string, to: string) => Promise<void>>> = vi
    .fn<(from: string, to: string) => Promise<void>>()
    .mockResolvedValue(undefined);
  const controller: GraphConnectionGesture = new GraphConnectionGesture(
    {
      source,
      selectSource: (id: string): void => source.set(id),
      cancel: (): void => source.set(null),
      connect,
    },
    { nodes: (): readonly PositionedNode[] => [node], draw: (): void => undefined },
  );

  return { controller, source, connect };
}

afterEach((): void => {
  vi.useRealTimers();
});

it('waits for the double-click window before connecting a mouse-selected target', (): void => {
  vi.useFakeTimers();
  const { controller, connect }: ReturnType<typeof gesture> = gesture();

  expect(controller.click(new MouseEvent('click'), node)).toBe(true);
  vi.advanceTimersByTime(EXPECTED_CLICK_WINDOW_MS - 1);

  expect(connect).not.toHaveBeenCalled();

  vi.advanceTimersByTime(1);

  expect(connect).toHaveBeenCalledExactlyOnceWith('source', 'target');
});

it('cancels the pending single click when a double click creates a self-connection or the graph is disposed', (): void => {
  vi.useFakeTimers();
  const { controller, source, connect }: ReturnType<typeof gesture> = gesture();

  controller.click(new MouseEvent('click'), node);
  controller.selfConnect(node);
  vi.advanceTimersByTime(1000);

  expect(connect).toHaveBeenCalledExactlyOnceWith('target', 'target');

  source.set('source');
  controller.click(new MouseEvent('click'), node);
  controller.cancelScheduled();
  vi.advanceTimersByTime(1000);

  expect(connect).toHaveBeenCalledTimes(1);
});
