import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { afterEach, expect, it, vi } from 'vitest';

import { ActionFeedbackService } from './action-feedback.service';
import { NotificationService } from './notification.service';

afterEach((): void => {
  vi.useRealTimers();
});

it('expires replacement statuses without dismissing the pending action', (): void => {
  vi.useFakeTimers();
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
  });
  const statuses: NotificationService = TestBed.inject(NotificationService);
  const actions: ActionFeedbackService = TestBed.inject(ActionFeedbackService);
  const actionId: string = actions.publish({
    owner: 'model-validation',
    title: 'Review',
    description: 'Findings',
    severity: 'error',
    label: 'View',
    run: (): void => undefined,
    cancel: (): void => undefined,
  });
  const previous: string = statuses.show({ status: 'error', message: 'First' });
  const current: string = statuses.show({ status: 'success', message: 'Second' });

  statuses.dismiss(previous);

  expect(statuses.current()?.id).toBe(current);

  vi.advanceTimersByTime(60_000);

  expect(statuses.current()).toBeNull();
  expect(actions.current()?.id).toBe(actionId);
});

it('keeps a failed model-validation action retryable and reports its error', async (): Promise<void> => {
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
  });
  const actions: ActionFeedbackService = TestBed.inject(ActionFeedbackService);
  const statuses: NotificationService = TestBed.inject(NotificationService);
  const findingsId: string = actions.publish({
    owner: 'model-validation',
    title: 'Review',
    description: 'Findings',
    severity: 'error',
    label: 'View',
    run: (): Promise<void> => Promise.reject(new Error('Could not open findings')),
    cancel: (): void => undefined,
  });
  const findings: ReturnType<typeof actions.current> = actions.current();

  if (!findings) throw new Error('Expected model findings.');

  await actions.run(findings);

  expect(statuses.current()?.message).toBe('Could not open findings');
  expect(actions.current()?.id).toBe(findingsId);
  expect(actions.cancelCurrent()).toBe(true);
  expect(actions.current()).toBeNull();
});

it('opens an inline error link without consuming a pending model action', async (): Promise<void> => {
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
  });
  const notifications: NotificationService = TestBed.inject(NotificationService);
  const actions: ActionFeedbackService = TestBed.inject(ActionFeedbackService);
  const actionId: string = actions.publish({
    owner: 'model-validation',
    title: 'Review',
    description: 'Findings',
    severity: 'error',
    label: 'View',
    run: (): void => undefined,
    cancel: (): void => undefined,
  });
  const open: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  notifications.show({
    status: 'error',
    message: 'Shelfmark already exists.',
    link: { label: 'Shelfmark', href: '#/ws/project/1', open },
  });
  const notification: ReturnType<typeof notifications.current> = notifications.current();

  if (!notification) throw new Error('Missing error notification.');

  await notifications.followLink(notification);

  expect(open).toHaveBeenCalledOnce();
  expect(notifications.current()).toBeNull();
  expect(actions.current()?.id).toBe(actionId);
});
