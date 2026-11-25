import { ChangeDetectionStrategy, Component, input, type InputSignal } from '@angular/core';
import { ScrollOverflowDirective } from '../../../../directives/scroll-overflow.directive';
import { ScrollHintsComponent } from '../scroll-hints/scroll-hints.component';

/** One scroll surface, with optional actions that remain visible below it. */
@Component({
  selector: 'nori-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScrollOverflowDirective, ScrollHintsComponent],
  template: `
    <div class="settings-page" [class.settings-page-navigation]="navigation()">
      <ng-content select="[noriSettingsHeader]" />
      <div class="nori-scroll-frame flex-1">
        <div noriScrollOverflow #scroll="scrollOverflow" class="settings-scroll editor-panel-scroll">
          <ng-content />
        </div>
        <nori-scroll-hints [up]="scroll.canScrollUp()" [down]="scroll.canScrollDown()" />
      </div>
      <ng-content select="[noriSettingsActions]" />
    </div>
  `,
  styleUrl: './settings-page.component.scss',
})
export class SettingsPageComponent {
  public readonly navigation: InputSignal<boolean> = input(false);
}
