import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { List, ListItemTemplate, Message } from '@sushi-kit/angular';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';

/** Lists the model's validation findings. */
@Component({
  selector: 'nori-model-diagnostics-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, List, ListItemTemplate, Message],
  templateUrl: './model-diagnostics.dialog.html',
})
export class ModelDiagnosticsDialog {
  protected readonly workspace: WorkspaceService = inject(WorkspaceService);
}
