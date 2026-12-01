import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, expect, it, vi } from 'vitest';

import { type Manifest } from '../../models/manifest';
import { type ModelRecord } from '../../models/model-record';
import { ProjectRepositoryService } from './project-repository.service';
import { ProjectService } from './project.service';

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: Error): void;
}

const find: ReturnType<typeof vi.fn<(id: string) => Promise<Manifest | undefined>>> = vi.fn();
const loadRecords: ReturnType<typeof vi.fn<(id: string) => Promise<ModelRecord[]>>> = vi.fn();

function deferred<T>(): Deferred<T> {
  let resolve: ((value: T) => void) | undefined;
  let reject: ((error: Error) => void) | undefined;
  const promise: Promise<T> = new Promise((accept: (value: T | PromiseLike<T>) => void, fail: (error: Error) => void): void => {
    resolve = accept;
    reject = fail;
  });

  if (!resolve || !reject) throw new Error('Deferred load was not initialised.');

  return { promise, resolve, reject };
}

function manifest(projectId: string): Manifest {
  return {
    projectId,
    name: projectId,
    description: '',
    metamodelName: 'RAMEN',
    metamodelId: 'base',
    metamodelVersion: '1',
    createdAt: '',
    updatedAt: '',
    manifestVersion: '1',
    appVersion: '1',
  };
}

async function settleLoads(): Promise<void> {
  // Finish the promise rejection chain before checking that no stale error was published.
  await new Promise<void>((resolve: () => void): void => {
    window.setTimeout(resolve, 0);
  });
}

beforeEach((): void => {
  find.mockReset();
  loadRecords.mockReset().mockResolvedValue([]);
  TestBed.configureTestingModule({
    providers: [
      { provide: TranslocoService, useValue: { translate: (key: string): string => key } },
      { provide: ProjectRepositoryService, useValue: { find, loadRecords } },
    ],
  });
});

it('ignores a load failure after another project has been selected', async (): Promise<void> => {
  const pending: Deferred<Manifest | undefined> = deferred();

  find.mockImplementation((id: string): Promise<Manifest | undefined> =>
    id === 'old' ? pending.promise : Promise.resolve(manifest(id)),
  );
  const projects: ProjectService = TestBed.inject(ProjectService);

  projects.selectProject('old');
  TestBed.tick();
  projects.selectProject('new');
  TestBed.tick();
  await vi.waitFor((): void => expect(projects.loadedProjectId()).toBe('new'));

  pending.reject(new Error('Old project failed'));
  await settleLoads();

  expect(projects.error()).toBeNull();
  expect(projects.selectedManifest()?.projectId).toBe('new');
});

it('ignores the first load after leaving and returning to the same project', async (): Promise<void> => {
  const first: Deferred<Manifest | undefined> = deferred();
  const latest: Deferred<Manifest | undefined> = deferred();

  find.mockReturnValueOnce(first.promise).mockResolvedValueOnce(manifest('other')).mockReturnValueOnce(latest.promise);
  const projects: ProjectService = TestBed.inject(ProjectService);

  projects.selectProject('same');
  TestBed.tick();
  projects.selectProject('other');
  TestBed.tick();
  projects.selectProject('same');
  TestBed.tick();

  latest.resolve({ ...manifest('same'), name: 'Latest load' });
  await vi.waitFor((): void => expect(projects.selectedManifest()?.name).toBe('Latest load'));
  first.resolve({ ...manifest('same'), name: 'Obsolete load' });
  await settleLoads();

  expect(projects.selectedManifest()?.name).toBe('Latest load');
  expect(projects.error()).toBeNull();
});

it('reports a failure for the current load', async (): Promise<void> => {
  find.mockRejectedValue(new Error('Current project failed'));
  const projects: ProjectService = TestBed.inject(ProjectService);

  projects.selectProject('current');
  TestBed.tick();
  await vi.waitFor((): void => expect(projects.error()).toBe('Current project failed'));

  expect(projects.loadedProjectId()).toBeNull();
});
