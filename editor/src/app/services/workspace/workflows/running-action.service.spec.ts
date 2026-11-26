import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { LucideEraser } from '@lucide/angular';
import { Subject } from 'rxjs';
import { beforeEach, expect, it, vi } from 'vitest';
import en from '../../../i18n/en.json';
import { TranslationLoader } from '../../../i18n/translation-loader';
import { ActionFeedbackService } from '../../interaction/action-feedback.service';
import { InteractionStateService } from '../../interaction/interaction-state.service';
import { ProjectService } from '../../projects/project.service';
import { RunningActionService, type RunningActionOptions } from './running-action.service';

let changes: Subject<string>;
let revision: string;
const resume: ReturnType<typeof vi.fn<(signal: AbortSignal) => Promise<void>>> = vi.fn<(signal: AbortSignal) => Promise<void>>();

beforeEach((): void => {
  changes = new Subject<string>();
  revision = '1';
  resume.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader }),
      {
        provide: ProjectService,
        useValue: {
          modelChanges$: changes,
          selectedProjectId: signal('project'),
          getProjectRevision: (): Promise<string> => Promise.resolve(revision),
        },
      },
      { provide: ActionFeedbackService, useValue: { publish: (): string => 'feedback', release: vi.fn() } },
    ],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});

function options(allowPropertyEdits: boolean): RunningActionOptions {
  return {
    icon: LucideEraser.icon,
    severity: 'error',
    projectId: 'project',
    titleKey: 'editor.runningDeletion',
    descriptionKey: 'editor.runningDeletionHint',
    allowPropertyEdits,
    resume,
  };
}

it('retains a data type review after property saves and resumes against the latest revision', async (): Promise<void> => {
  const running: RunningActionService = TestBed.inject(RunningActionService);
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  expect(await running.start(options(true))).toBe(true);
  revision = '2';
  changes.next('project');
  expect(running.current()).not.toBeNull();
  expect(gate.current().phase).toBe('decision');
  await running.resume();
  expect(resume).toHaveBeenCalledOnce();
  expect(running.current()).toBeNull();
  expect(gate.current().phase).toBe('ready');
});

it('discards a strict removal review if its captured model revision changes', async (): Promise<void> => {
  const running: RunningActionService = TestBed.inject(RunningActionService);
  expect(await running.start(options(false))).toBe(true);
  revision = '2';
  await running.resume();
  expect(resume).not.toHaveBeenCalled();
  expect(running.current()).toBeNull();
  expect(TestBed.inject(InteractionStateService).current().phase).toBe('ready');
});
