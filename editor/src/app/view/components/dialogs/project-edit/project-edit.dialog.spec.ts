import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { provideTestConfirmation } from '../../../../../testing/dialogs';
import type { Manifest, UpdateManifest } from '../../../../models/manifest';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ProjectService } from '../../../../services/projects/project.service';
import { ProjectEditDialog } from './project-edit.dialog';
import { stubResizeObserver, typeInto } from '../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../testing/translations';

const project: Manifest = {
  projectId: 'project',
  name: 'Edition',
  description: 'Original description',
  metamodelName: 'RAMEN',
  metamodelId: 'ramen',
  metamodelVersion: '1',
  createdAt: '',
  updatedAt: '',
  manifestVersion: '1',
  appVersion: '1',
};
const updateProject: ReturnType<typeof vi.fn<(id: string, patch: UpdateManifest) => Promise<void>>> =
  vi.fn<(id: string, patch: UpdateManifest) => Promise<void>>();
let fixture: ComponentFixture<ProjectEditDialog>;
let host: HTMLElement;

beforeEach(async (): Promise<void> => {
  stubResizeObserver();
  updateProject.mockReset().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideTestConfirmation(),
      provideEnglishTranslations(),
      { provide: ProjectService, useValue: { updateProject, reportError: vi.fn() } },
    ],
  });
  fixture = TestBed.createComponent(ProjectEditDialog);
  fixture.componentRef.setInput('project', project);
  TestBed.inject(DialogService).open(ProjectEditDialog);
  await fixture.whenStable();
  host = fixture.nativeElement as HTMLElement;
});

afterEach((): void => {
  vi.unstubAllGlobals();
});

it('saves valid edits automatically and keeps the dialog open without action buttons', async (): Promise<void> => {
  expect(updateProject).not.toHaveBeenCalled();
  expect(host.querySelector('footer')).toBeNull();

  typeInto(host, 'input[name=name]', 'Updated edition');

  await vi.waitFor((): void =>
    expect(updateProject).toHaveBeenCalledWith('project', {
      name: 'Updated edition',
      description: 'Original description',
    }),
  );
  expect(TestBed.inject(DialogService).current()?.component).toBe(ProjectEditDialog);
});

it('keeps the last saved values when inputs are invalid', async (): Promise<void> => {
  typeInto(host, 'input[name=name]', 'ab');
  await fixture.whenStable();

  expect(updateProject).not.toHaveBeenCalled();

  typeInto(host, 'textarea', 'x'.repeat(2001));
  typeInto(host, 'input[name=name]', 'Valid name');
  await fixture.whenStable();

  expect(updateProject).not.toHaveBeenCalled();

  typeInto(host, 'textarea', 'Short description');

  await vi.waitFor((): void =>
    expect(updateProject).toHaveBeenLastCalledWith('project', {
      name: 'Valid name',
      description: 'Short description',
    }),
  );
});

it('preserves the latest edit after closing while an earlier save is still running', async (): Promise<void> => {
  let finish: () => void = (): void => undefined;

  updateProject.mockImplementationOnce(
    (): Promise<void> =>
      new Promise<void>((resolve: (value: void | PromiseLike<void>) => void): void => {
        finish = resolve;
      }),
  );
  typeInto(host, 'input[name=name]', 'First name');

  await vi.waitFor((): void => expect(updateProject).toHaveBeenCalledTimes(1));

  typeInto(host, 'textarea', 'Newest description');
  typeInto(host, 'input[name=name]', 'Latest name');
  TestBed.inject(DialogService).close();
  fixture.destroy();
  finish();

  await vi.waitFor((): void => expect(updateProject).toHaveBeenCalledTimes(2));
  expect(updateProject).toHaveBeenLastCalledWith('project', { name: 'Latest name', description: 'Newest description' });
});

it('reports a failed save and permits a later edit to retry', async (): Promise<void> => {
  updateProject.mockRejectedValueOnce(new Error('Storage unavailable'));
  typeInto(host, 'input[name=name]', 'First name');

  await vi.waitFor((): void => expect(TestBed.inject(DialogService).error()).toBe('Storage unavailable'));

  typeInto(host, 'input[name=name]', 'Second name');

  await vi.waitFor((): void => expect(updateProject).toHaveBeenCalledTimes(2));
  await vi.waitFor((): void => expect(TestBed.inject(DialogService).error()).toBeNull());
});
