import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
  type InputSignal,
  type InputSignalWithTransform,
} from '@angular/core';

/** Shared empty or no-results state: an optional projected icon, a message and an optional hint. */
@Component({
  selector: 'nori-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'nori-empty-state', role: 'status', '[class.is-compact]': 'compact()' },
  template: `
    @if (!compact()) {
      <ng-content select="[emptyStateIcon]" />
    }
    <p class="nori-empty-state-message">{{ message() }}</p>
    @if (hint()) {
      <p class="nori-empty-state-hint">{{ hint() }}</p>
    }
  `,
  styleUrl: './empty-state.component.scss',
})
export class EmptyStateComponent {
  public readonly message: InputSignal<string> = input.required<string>();
  public readonly hint: InputSignal<string> = input('');
  /** Inline variant for small lists inside panels: no icon and no vertical padding. */
  public readonly compact: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
}
