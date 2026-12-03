import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { expect, it } from 'vitest';

import de from '../i18n/de.json';
import { createTestWorkspace, type TestWorkspace } from '../../testing/workspace';

it('reports missing workspace selections in the active interface language', (): void => {
  const workspace: TestWorkspace = createTestWorkspace();
  const translations: TranslocoService = TestBed.inject(TranslocoService);

  translations.setAvailableLangs(['en', 'de']);
  translations.setTranslation(de, 'de');
  translations.setActiveLang('de');
  workspace.projectId.set(null);
  TestBed.tick();

  expect((): void => {
    workspace.store.getDraft();
  }).toThrow(de.editor.workspaceErrors.noModelSelected);
  expect((): void => {
    workspace.store.getWorkspace();
  }).toThrow(de.editor.workspaceErrors.noProjectLoaded);
});

it('detaches model snapshots and clears incompatible node and relationship selections', (): void => {
  const workspace: TestWorkspace = createTestWorkspace();
  const models: ReturnType<typeof workspace.store.getModels> = workspace.store.getModels();
  const model: (typeof models)[number] | undefined = models.at(-1);

  if (!model) throw new Error('Missing fixture model.');

  model.name = 'Changed outside the store';

  expect(workspace.store.getDraft().getModel().name).toBe('Test workspace');
  workspace.store.setCurrentNodeId('node');
  workspace.store.setCurrentRelationId('relation');

  expect(workspace.store.currentNodeId()).toBeNull();
  workspace.store.setCurrentNodeId('another-node');

  expect(workspace.store.currentRelationId()).toBeNull();
});
