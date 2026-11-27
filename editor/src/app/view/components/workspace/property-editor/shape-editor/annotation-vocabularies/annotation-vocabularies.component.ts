import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideBookOpen, LucidePlus, LucideCheck, LucideTags } from '@lucide/angular';
import { Button, List, ListItemTemplate, Message } from '@sushi-kit/angular';
import { SettingsLayoutComponent, SettingsSidebarDirective } from '../../../../shared/settings-layout/settings-layout.component';
import { SettingsPageComponent } from '../../../../shared/settings-layout/settings-page.component';
import { SettingsHeadingDirective } from '../../../../shared/settings-layout/settings-heading.directive';
import { WorkspaceService } from '../../../../../../services/workspace/workspace.service';
import { ANNOTATION_VOCABULARIES, type AnnotationPreset, type AnnotationVocabulary } from './annotation-vocabularies';

@Component({
  selector: 'nori-annotation-vocabularies',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    Button,
    List,
    ListItemTemplate,
    Message,
    LucideBookOpen,
    LucidePlus,
    LucideCheck,
    LucideTags,
    SettingsLayoutComponent,
    SettingsSidebarDirective,
    SettingsPageComponent,
    SettingsHeadingDirective,
  ],
  templateUrl: './annotation-vocabularies.component.html',
  styleUrl: './annotation-vocabularies.component.scss',
})
export class AnnotationVocabulariesComponent {
  public readonly existingTypes: InputSignal<readonly string[]> = input<readonly string[]>([]);
  public readonly nodeId: InputSignal<string> = input.required<string>();
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  protected readonly vocabularies: readonly AnnotationVocabulary[] = ANNOTATION_VOCABULARIES;
  protected readonly selectedId: WritableSignal<string> = signal('text-editor');
  protected readonly selected: Signal<AnnotationVocabulary | undefined> = computed(() =>
    this.vocabularies.find((item) => item.id === this.selectedId()),
  );
  protected readonly added: WritableSignal<readonly string[]> = signal<readonly string[]>([]);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly pending: WritableSignal<boolean> = signal(false);
  protected hasType(type: string): boolean {
    return this.existingTypes().includes(type) || this.added().includes(type);
  }
  protected async add(annotation: AnnotationPreset): Promise<void> {
    if (this.pending() || this.hasType(annotation.type) || this.workspace.store.currentNodeId() !== this.nodeId()) return;
    this.error.set(null);
    this.pending.set(true);
    try {
      await this.workspace.actions.createAnnotationShapes([{ nodeId: this.nodeId(), ...annotation }]);
      this.added.update((types) => [...types, annotation.type]);
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.pending.set(false);
    }
  }
}
