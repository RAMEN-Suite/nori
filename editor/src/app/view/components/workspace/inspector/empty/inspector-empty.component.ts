import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideMousePointer2 } from '@lucide/angular';

/** Inspector placeholder shown while nothing is selected. */
@Component({
  selector: 'nori-inspector-empty',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, LucideMousePointer2],
  templateUrl: './inspector-empty.component.html',
  styleUrl: './inspector-empty.component.scss',
})
export class InspectorEmptyComponent {}
