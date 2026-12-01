import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  type InputSignal,
  type OutputEmitterRef,
  DestroyRef,
  inject,
} from '@angular/core';

import { TranslocoDirective } from '@jsverse/transloco';
import { Button, Divider, InputNumber } from '@sushi-kit/angular';
import type { Bounds } from '@ramen-suite/core/model';

export function formatCardinality({ lowerBound, upperBound }: Bounds): string {
  return lowerBound === upperBound ? String(lowerBound) : `${lowerBound}…${upperBound === -1 ? '∞' : upperBound}`;
}
export function equalCardinality(left: Bounds, right: Bounds): boolean {
  return left.lowerBound === right.lowerBound && left.upperBound === right.upperBound;
}
/** Cardinality presets plus custom minimum and maximum values. */
@Component({
  selector: 'nori-cardinality-options',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, Button, Divider, InputNumber],
  templateUrl: './cardinality-options.component.html',
})
export class CardinalityOptionsComponent {
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  public readonly bounds: InputSignal<Bounds> = input.required();
  public readonly inputId: InputSignal<string> = input.required();
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly saving: InputSignal<boolean> = input(false);
  public readonly error: InputSignal<string | null> = input<string | null>(null);
  public readonly save: InputSignal<(bounds: Bounds) => Promise<boolean>> = input.required();
  public readonly presetSaved: OutputEmitterRef<void> = output();
  protected readonly rangeLabel: (bounds: Bounds) => string = formatCardinality;
  protected readonly sameBounds: (left: Bounds, right: Bounds) => boolean = equalCardinality;
  protected readonly presets: readonly { key: string; bounds: Bounds }[] = [
    { key: 'editor.propertyCardinality.list.label', bounds: { lowerBound: 0, upperBound: -1 } },
    { key: 'editor.propertyCardinality.optional.label', bounds: { lowerBound: 0, upperBound: 1 } },
    { key: 'editor.propertyCardinality.required.label', bounds: { lowerBound: 1, upperBound: 1 } },
    { key: 'editor.propertyCardinality.nonEmpty.label', bounds: { lowerBound: 1, upperBound: -1 } },
  ];
  protected async selectPreset(bounds: Bounds): Promise<void> {
    if (!this.disabled() && (await this.save()(bounds)) && !this.destroyRef.destroyed) this.presetSaved.emit();
  }
  protected async saveCustom(minimum: InputNumber, maximum: InputNumber): Promise<void> {
    if (this.disabled()) return;

    const previous: Bounds = this.bounds();
    const minimumValue: number | null = minimum.value();
    const maximumValue: number | null = maximum.value();
    const lowerBound: number = this.readCount(minimumValue, 0, previous.lowerBound);
    const upper: number = this.readCount(maximumValue, -1, previous.upperBound);
    const bounds: Bounds = { lowerBound, upperBound: upper === -1 ? -1 : Math.max(lowerBound, upper) };
    const saved: boolean = await this.save()(bounds);

    if (minimum.value() !== minimumValue || maximum.value() !== maximumValue) return;

    const displayed: Bounds = saved ? bounds : this.bounds();

    minimum.value.set(displayed.lowerBound);
    maximum.value.set(displayed.upperBound === -1 ? null : displayed.upperBound);
  }
  private readCount(value: number | null, empty: number, previous: number): number {
    if (value === null) return empty;

    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : previous;
  }
}
