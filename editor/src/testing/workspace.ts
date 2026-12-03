import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { type Model } from '@ramen-suite/core/model';
import { RamenModel } from '@ramen-suite/core/ramen';

import { provideTestConfirmation } from './dialogs';
import { provideEnglishTranslations } from './translations';
import { type ModelRecord } from '../app/models/model-record';
import { WorkspaceStore } from '../app/states/workspace.store';
import { ProjectService } from '../app/services/projects/project.service';
import { NavigationService } from '../app/services/interaction/navigation.service';

export interface TestWorkspace {
  readonly store: WorkspaceStore;
  readonly projectId: WritableSignal<string | null>;
  readonly selectionChanges: Subject<string>;
}

function modelRecord(model: Model, levelIndex: number): ModelRecord {
  return {
    projectId: 'project',
    modelId: model.id,
    gmodel: model,
    name: model.name,
    levelIndex,
    revision: 1,
    createdAt: '',
    updatedAt: '',
  };
}

/** Creates a real Core workspace with only project persistence and routing replaced. */
export function createTestWorkspace(): TestWorkspace {
  const projectId: WritableSignal<string | null> = signal('project');
  const selectionChanges: Subject<string> = new Subject();
  const records: WritableSignal<ModelRecord[]> = signal(RamenModel.create('Test workspace').getModels().map(modelRecord));

  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      provideTestConfirmation(),
      {
        provide: ProjectService,
        useValue: {
          loadedProjectId: projectId,
          selectedProjectId: projectId,
          projectSelectionChanges$: selectionChanges,
          records,
          recordsByLevelIndex: (): Map<number, ModelRecord> =>
            new Map(records().map((record: ModelRecord): [number, ModelRecord] => [record.levelIndex, record])),
          recordsByModelId: (): Map<string, ModelRecord> =>
            new Map(records().map((record: ModelRecord): [string, ModelRecord] => [record.modelId, record])),
          saveModels: (): Promise<void> => Promise.resolve(),
        },
      },
      { provide: NavigationService, useValue: { navigateToLocation: (): Promise<boolean> => Promise.resolve(true) } },
    ],
  });
  const store: WorkspaceStore = TestBed.inject(WorkspaceStore);

  TestBed.tick();

  return { store, projectId, selectionChanges };
}
