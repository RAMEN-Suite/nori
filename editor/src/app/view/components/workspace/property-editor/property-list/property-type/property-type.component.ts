import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  input,
  inject,
  output,
  viewChild,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideBookOpen, LucideLayers } from '@lucide/angular';
import { Autocomplete, AutocompleteItemTemplate, Button } from '@sushi-kit/angular';

import type { DataTypeOption } from '../../../../../../utils/data-type-options';
import { TooltipDirective } from '../../../../../../directives/tooltip.directive';

/** Data type picker for a property, including the list toggle and the data type shortcut. */
@Component({
  selector: 'nori-property-type',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, Autocomplete, AutocompleteItemTemplate, Button, LucideBookOpen, LucideLayers, TooltipDirective],
  templateUrl: './property-type.component.html',
})
export class PropertyTypeComponent {
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly bookButton: Signal<ElementRef<HTMLButtonElement> | undefined> =
    viewChild<ElementRef<HTMLButtonElement>>('dataTypesButton');
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly autocomplete: Signal<Autocomplete | undefined> = viewChild(Autocomplete);
  public readonly options: InputSignal<readonly DataTypeOption[]> = input.required();
  public readonly value: InputSignal<string> = input.required();
  public readonly invalid: InputSignal<boolean> = input(false);
  public readonly multipleInvalid: InputSignal<boolean> = input(false);
  public readonly multipleDisabled: InputSignal<boolean> = input(false);
  public readonly multiple: InputSignal<boolean> = input(false);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly label: InputSignal<string> = input.required();
  public readonly manageDataTypes: OutputEmitterRef<string> = output<string>();
  public readonly typeChange: OutputEmitterRef<string> = output();
  public readonly arrayChange: OutputEmitterRef<boolean> = output();
  protected readonly suggestionsMessage: (count: number) => string = (count: number): string =>
    this.translations.translate(count === 1 ? 'common.suggestionOne' : 'common.suggestionMany', { count });

  public constructor() {
    const document: Document = inject(DOCUMENT);
    const listener: (event: PointerEvent) => void = (event: PointerEvent): void => this.handleBookPointerDown(event);

    document.addEventListener('pointerdown', listener, { capture: true });
    inject(DestroyRef).onDestroy((): void => document.removeEventListener('pointerdown', listener, { capture: true }));
  }

  // Handle the inset action before Sushi dismisses its transparent popup backdrop.
  private handleBookPointerDown(event: PointerEvent): void {
    if (
      !this.isPopupBackdrop(event.target) ||
      !this.isBookPoint(event) ||
      !this.element.nativeElement.querySelector('input[role="combobox"][aria-expanded="true"]')
    )
      return;

    event.preventDefault();
    event.stopPropagation();
    this.openDataTypes();
  }

  private isPopupBackdrop(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && target.classList.contains('cdk-overlay-transparent-backdrop');
  }

  private isBookPoint(event: MouseEvent): boolean {
    const rect: DOMRect | undefined = this.bookButton()?.nativeElement.getBoundingClientRect();

    return (
      !!rect &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }

  protected openDataTypes(): void {
    this.restoreType();
    this.autocomplete()?.hide();
    this.manageDataTypes.emit(this.value());
  }

  protected restoreType(): void {
    const control: Autocomplete | undefined = this.autocomplete();

    if (control?.value() === null) control.value.set(this.value());
  }

  protected selectType(value: unknown): void {
    if (typeof value !== 'string' || !this.options().some((option: DataTypeOption): boolean => option.value === value)) return;

    this.typeChange.emit(value);
    // Let Sushi complete its selection and clear the query before closing.
    queueMicrotask((): void => {
      this.autocomplete()?.hide();
    });
  }
}
