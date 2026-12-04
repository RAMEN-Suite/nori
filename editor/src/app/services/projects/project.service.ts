import { computed, effect, inject, Injectable, signal, type Signal, type WritableSignal } from '@angular/core';
import { Subject, type Observable } from 'rxjs';

import { TranslocoService } from '@jsverse/transloco';
import { type Model } from '@ramen-suite/core/model';
import { RAMEN_MODEL, RamenModel } from '@ramen-suite/core/ramen';

import { type CreateManifest, type Manifest, type UpdateManifest } from '../../models/manifest';
import { type ModelRecord, type ViewSettings } from '../../models/model-record';
import { OperationError } from '../../models/operation-error';
import { indexBy } from '../../utils/collections';
import { errorMessage } from '../../utils/error-message';
import { readProjectForEditing, type ImportedProject } from '../../utils/project-import';
import { type DroppedRule } from '../../utils/rule-import';
import { ProjectRepositoryService } from './project-repository.service';

/** Coordinates project loading and mutations, exposing the selected project’s reactive state. */
@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly repository: ProjectRepositoryService = inject(ProjectRepositoryService);
  private loadRequest: number = 0;

  private readonly projectSelectionChanges: Subject<string | null> = new Subject<string | null>();
  public readonly projectSelectionChanges$: Observable<string | null> = this.projectSelectionChanges.asObservable();

  public readonly manifests: WritableSignal<Manifest[]> = signal([]);
  public readonly records: WritableSignal<ModelRecord[]> = signal([]);
  public readonly selectedProjectId: WritableSignal<string | null> = signal(null);
  public readonly loadedProjectId: WritableSignal<string | null> = signal(null);
  public readonly selectedManifest: WritableSignal<Manifest | null> = signal(null);
  public readonly error: WritableSignal<string | null> = signal(null);

  public readonly recordsByLevelIndex: Signal<ReadonlyMap<number, ModelRecord>> = computed((): ReadonlyMap<number, ModelRecord> =>
    indexBy(this.records(), (record: ModelRecord): number => record.levelIndex),
  );
  public readonly recordsByModelId: Signal<ReadonlyMap<string, ModelRecord>> = computed((): ReadonlyMap<string, ModelRecord> =>
    indexBy(this.records(), (record: ModelRecord): string => record.gmodel.id),
  );
  public readonly modelsById: Signal<ReadonlyMap<string, Model>> = computed((): ReadonlyMap<string, Model> =>
    indexBy(
      this.records().map((record: ModelRecord): Model => record.gmodel),
      (model: Model): string => model.id,
    ),
  );

  public constructor() {
    effect((): void => {
      const projectId: string | null = this.selectedProjectId();
      const request: number = ++this.loadRequest;

      this.loadedProjectId.set(null);
      this.records.set([]);
      this.selectedManifest.set(null);

      if (projectId) {
        void this.loadProject(projectId, request).catch((error: unknown): void => {
          if (this.isCurrentLoad(projectId, request)) this.reportError(error);
        });
      }
    });
  }

  public reportError(error: unknown): void {
    this.error.set(errorMessage(error, this.translations));
  }

  public async projectExists(id: string): Promise<boolean> {
    return (await this.repository.find(id)) !== undefined;
  }

  public selectProject(id: string | null): void {
    if (id === this.selectedProjectId()) return;

    this.selectedProjectId.set(id);
    this.projectSelectionChanges.next(id);
  }

  public async refreshManifests(): Promise<void> {
    this.manifests.set(await this.repository.list());
  }

  public async createProject(input: CreateManifest, example?: Model): Promise<Manifest> {
    const draft: RamenModel = example ? RamenModel.load(example, [RAMEN_MODEL]) : RamenModel.create(input.name);

    return this.persistProject(input, draft.getModels());
  }

  public async updateProject(id: string, patch: UpdateManifest): Promise<void> {
    await this.repository.update(id, patch);
    await this.refreshManifests();
    const manifest: Manifest | undefined = await this.repository.find(id);

    if (id === this.selectedProjectId()) this.selectedManifest.set(manifest ?? null);
  }

  public async duplicateProject(id: string): Promise<void> {
    await this.repository.duplicate(id);
    await this.refreshManifests();
  }

  public async removeProject(id: string): Promise<void> {
    await this.repository.remove(id);

    if (this.selectedProjectId() === id) this.selectProject(null);

    await this.refreshManifests();
  }

  public async saveModels(
    projectId: string,
    models: readonly Model[],
    recoveredViews?: ReadonlyMap<string, ViewSettings>,
  ): Promise<void> {
    const records: ModelRecord[] = await this.repository.saveModels(projectId, models, recoveredViews);

    if (projectId === this.selectedProjectId()) this.records.set(records);

    try {
      await this.refreshManifests();
    } catch (error: unknown) {
      // The model transaction is committed; a list-refresh error must not masquerade as a failed save.
      this.reportError(error);
    }
  }

  public async updateView(id: string, patch: Partial<ViewSettings>): Promise<void> {
    const view: ViewSettings = await this.repository.updateView(id, patch);

    this.records.update((records: ModelRecord[]): ModelRecord[] =>
      records.map((record: ModelRecord): ModelRecord => (record.modelId === id ? { ...record, view } : record)),
    );
  }

  public async importProject(input: unknown): Promise<{ projectId: string; droppedRules: readonly DroppedRule[] }> {
    const { root: model, models, project, droppedRules }: ImportedProject = readProjectForEditing(input);
    const inputManifest: CreateManifest = {
      name: project?.name ?? model.name,
      description: project?.description ?? '',
      metamodelName: RAMEN_MODEL.name,
      metamodelId: RAMEN_MODEL.id,
      metamodelVersion: RAMEN_MODEL.version,
    };
    const manifest: Manifest = await this.persistProject(inputManifest, models);

    return { projectId: manifest.projectId, droppedRules };
  }

  private async loadProject(id: string, request: number): Promise<void> {
    const [manifest, records]: [Manifest | undefined, ModelRecord[]] = await Promise.all([
      this.repository.find(id),
      this.repository.loadRecords(id),
    ]);

    if (!this.isCurrentLoad(id, request)) return;

    if (!manifest) throw new OperationError('editor.operationErrors.projectMissing');

    this.selectedManifest.set(manifest);
    this.records.set(records);
    this.loadedProjectId.set(id);
  }

  private isCurrentLoad(id: string, request: number): boolean {
    return this.selectedProjectId() === id && this.loadRequest === request;
  }

  private async persistProject(input: CreateManifest, models: readonly Model[]): Promise<Manifest> {
    const manifest: Manifest = await this.repository.create(input, models);

    await this.refreshManifests();

    return manifest;
  }
}
