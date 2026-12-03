import { signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { type Relation } from '@ramen-suite/core/model';
import { beforeEach, expect, it } from 'vitest';

import { provideEnglishTranslations } from '../../../../../../testing/translations';
import { ProjectService } from '../../../../../services/projects/project.service';
import { ValidationBrowserService } from '../../../../../services/workspace/workflows/validation-browser.service';
import { WorkspaceService } from '../../../../../services/workspace/workspace.service';
import { type ValidationFinding } from '../../../../../utils/validation-findings';
import { RelationshipRowComponent } from './relationship-row.component';

const relation: Relation = {
  kind: 'Relation',
  id: 'Relation00000001',
  name: 'PART_OF',
  superTypes: [],
  from: { id: 'SourceEnd0000001', nodeId: 'Text', bounds: { lowerBound: 0, upperBound: -1 } },
  to: { id: 'TargetEnd0000001', nodeId: 'Witness', bounds: { lowerBound: 3, upperBound: 1 } },
};
const findings: WritableSignal<readonly ValidationFinding[]> = signal([]);

function finding(modelId: string = 'model', relationId: string = relation.id): ValidationFinding {
  return {
    id: `${modelId}:${relationId}`,
    guidance: 'relationBounds',
    diagnostic: { code: 'RELATION_END_BOUNDS_INVALID', severity: 'error', message: 'English Core diagnostic' },
    targets: [
      {
        kind: 'relation',
        name: 'PART_OF',
        modelName: 'Edition',
        modelId,
        location: { projectId: 'project', levelIndex: 1, relationId, nodeId: 'Text' },
      },
    ],
  };
}

beforeEach((): void => {
  findings.set([]);
  TestBed.configureTestingModule({
    providers: [
      provideEnglishTranslations(),
      { provide: ValidationBrowserService, useValue: { findings } },
      { provide: ProjectService, useValue: {} },
      {
        provide: WorkspaceService,
        useValue: {
          store: { currentModel: (): { id: string } => ({ id: 'model' }), currentNodeColours: (): object => ({}) },
          queries: { resolveNode: (): undefined => undefined, resolveNodeLabel: (reference: string): string => reference },
        },
      },
    ],
  });
});

async function create(): Promise<ComponentFixture<RelationshipRowComponent>> {
  const fixture: ComponentFixture<RelationshipRowComponent> = TestBed.createComponent(RelationshipRowComponent);

  for (const [name, value] of Object.entries({
    relation,
    isIncoming: false,
    isSelfRelation: false,
    isReadOnly: false,
    isDisabled: false,
  })) {
    fixture.componentRef.setInput(name, value);
  }

  await fixture.whenStable();

  return fixture;
}

it('shows existing relationship errors as translated text and removes them after validation succeeds', async (): Promise<void> => {
  findings.set([finding()]);
  const fixture: ComponentFixture<RelationshipRowComponent> = await create();
  const element: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(element.querySelector('[role="alert"]')?.textContent).toContain('The relationship limits conflict');
  expect(element.textContent).not.toContain('English Core diagnostic');

  findings.set([]);
  fixture.componentRef.setInput('relation', { ...relation, to: { ...relation.to, bounds: { lowerBound: 1, upperBound: 1 } } });
  await fixture.whenStable();

  expect(element.querySelector('[role="alert"]')).toBeNull();
});

it('keeps errors on their own relationship and level', async (): Promise<void> => {
  findings.set([finding('other-model'), finding('model', 'OtherRelation001')]);
  const fixture: ComponentFixture<RelationshipRowComponent> = await create();
  const element: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(element.querySelector('[role="alert"]')).toBeNull();
});
