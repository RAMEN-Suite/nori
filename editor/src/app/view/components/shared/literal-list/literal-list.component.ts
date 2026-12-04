import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
  type InputSignal,
  type ModelSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { translateSignal, TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideEraser, LucideGripVertical, LucideList, LucidePlus, LucideTrash, LucideX } from '@lucide/angular';
import { type BuiltinType, type Constraint, type Literal } from '@ramen-suite/core/model';
import {
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogHeader,
  Input,
  OrderList,
  OrderListItemTemplate,
  type OrderListLabels,
  type OrderListReorderEvent,
} from '@sushi-kit/angular';

import { IconTooltipDirective, TooltipDirective } from '../../../../directives/tooltip.directive';
import { type ConfirmationMessage } from '../../../../models/confirmation-message';
import { ApplicationState } from '../../../../states/application.state';
import {
  literalIssue,
  literalText,
  literalValue,
  violatesRules,
  writeLiteral,
  type LiteralInput,
  type LiteralIssue,
} from '../../../../utils/literals';
import { ConfirmationContentComponent } from '../../dialogs/confirmation/confirmation-content/confirmation-content.component';
import { SettingsHeadingDirective } from '../settings-layout/settings-heading.directive';

interface LiteralDraft extends LiteralInput {
  readonly valueEdited: boolean;
}

interface LiteralError {
  readonly id: string;
  readonly issue: LiteralIssue;
}

interface LiteralItem {
  readonly label: string;
  readonly value: string;
  readonly literal: Literal;
}

const NEW_ROW: string = 'new';
const EMPTY_DRAFT: LiteralDraft = { name: '', value: '', valueEdited: false };

/** A data type's allowed values: each value has a name, and the value follows the name until it is edited. */
@Component({
  selector: 'nori-literal-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoDirective,
    LucideEraser,
    LucideGripVertical,
    LucideList,
    LucidePlus,
    LucideTrash,
    LucideX,
    Button,
    Card,
    Dialog,
    DialogBody,
    DialogHeader,
    Input,
    OrderList,
    OrderListItemTemplate,
    IconTooltipDirective,
    TooltipDirective,
    ConfirmationContentComponent,
    SettingsHeadingDirective,
  ],
  templateUrl: './literal-list.component.html',
  styleUrl: './literal-list.component.scss',
})
export class LiteralListComponent {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly appearance: ApplicationState = inject(ApplicationState);
  public readonly baseType: InputSignal<BuiltinType> = input.required();
  public readonly rules: InputSignal<readonly Constraint[]> = input<readonly Constraint[]>([]);
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly literals: ModelSignal<readonly Literal[]> = model<readonly Literal[]>([]);
  private readonly newName: Signal<ElementRef<HTMLInputElement> | undefined> = viewChild('newName');
  protected readonly drafts: WritableSignal<Readonly<Record<string, LiteralDraft>>> = signal({});
  protected readonly error: WritableSignal<LiteralError | null> = signal(null);
  protected readonly removalId: WritableSignal<string | null> = signal(null);
  private readonly removal: Signal<Literal | null> = computed(
    (): Literal | null => this.literals().find((literal: Literal): boolean => literal.id === this.removalId()) ?? null,
  );
  protected readonly NEW_ROW: string = NEW_ROW;
  protected readonly removalMessage: Signal<ConfirmationMessage | null> = computed((): ConfirmationMessage | null => {
    const literal: Literal | null = this.removal();

    if (!literal) return null;

    const shown: LiteralDraft = this.draft(literal.id, literal);
    const name: string = shown.name.trim() || literal.name;
    const value: string = shown.value.trim() || literalValue(name, this.baseType());

    return value === name
      ? { key: 'editor.literals.confirmRemove', params: { name } }
      : { key: 'editor.literals.confirmRemoveWithValue', params: { name, value } };
  });
  protected readonly items: Signal<readonly LiteralItem[]> = computed((): readonly LiteralItem[] =>
    this.literals().map((literal: Literal): LiteralItem => ({ label: literal.name, value: literal.id, literal })),
  );
  protected readonly reorderable: Signal<boolean> = computed(
    (): boolean => !this.disabled() && this.literals().length > 1 && !Object.keys(this.drafts()).length,
  );
  private readonly moveUpLabel: Signal<string> = translateSignal('editor.propertyOrder.up');
  private readonly moveDownLabel: Signal<string> = translateSignal('editor.propertyOrder.down');
  private readonly moveToTopLabel: Signal<string> = translateSignal('editor.propertyOrder.top');
  private readonly moveToBottomLabel: Signal<string> = translateSignal('editor.propertyOrder.bottom');
  private readonly instructionsLabel: Signal<string> = translateSignal('editor.propertyOrder.instructions');
  protected readonly orderLabels: Signal<Partial<OrderListLabels<LiteralItem>>> = computed(
    (): Partial<OrderListLabels<LiteralItem>> => ({
      reorder: (item: LiteralItem): string => this.translations.translate('editor.literals.reorder', { name: item.label }),
      moveUp: this.moveUpLabel(),
      moveDown: this.moveDownLabel(),
      moveToTop: this.moveToTopLabel(),
      moveToBottom: this.moveToBottomLabel(),
      instructions: this.instructionsLabel(),
      moved: (event: OrderListReorderEvent<LiteralItem>, count: number): string =>
        this.translations.translate('editor.propertyOrder.moved', {
          name: event.item.label,
          position: event.currentIndex + 1,
          count,
        }),
    }),
  );
  protected readonly violations: Signal<ReadonlySet<string>> = computed(
    (): ReadonlySet<string> =>
      new Set(
        this.literals()
          .filter((literal: Literal): boolean =>
            violatesRules(literalText(literal, this.baseType()), this.rules(), this.baseType()),
          )
          .map((literal: Literal): string => literal.id),
      ),
  );

  protected draft(id: string, literal?: Literal): LiteralDraft {
    const draft: LiteralDraft | undefined = this.drafts()[id];

    if (draft || !literal) return draft ?? EMPTY_DRAFT;

    const value: string = literalText(literal, this.baseType());

    return { name: literal.name, value, valueEdited: value !== literalValue(literal.name, this.baseType()) };
  }

  protected placeholder(id: string, literal?: Literal): string {
    return literalValue(this.draft(id, literal).name, this.baseType());
  }

  protected message(id: string): string | null {
    const error: LiteralError | null = this.error();

    if (error?.id === id) return this.translations.translate(`editor.literals.${error.issue}`);

    return this.violations().has(id) ? this.translations.translate('editor.literals.valueRules') : null;
  }

  protected changeName(id: string, name: string, literal?: Literal): void {
    const draft: LiteralDraft = this.draft(id, literal);

    this.setDraft(id, { ...draft, name, value: draft.valueEdited ? draft.value : literalValue(name, this.baseType()) });
  }

  protected changeValue(id: string, value: string, literal?: Literal): void {
    const draft: LiteralDraft = this.draft(id, literal);

    this.setDraft(id, { ...draft, value, valueEdited: !!value.trim() && value !== literalValue(draft.name, this.baseType()) });
  }

  protected leave(event: FocusEvent, literal?: Literal): void {
    const row: Element | null = event.target instanceof Element ? event.target.closest('[data-literal-row]') : null;

    if (row && event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;

    if (literal) this.save(literal);
    else if (this.draft(NEW_ROW).name.trim()) this.add(false);
    else this.cancel(NEW_ROW);
  }

  protected save(literal: Literal, event?: Event): void {
    event?.preventDefault();
    const draft: LiteralDraft | undefined = this.drafts()[literal.id];

    if (!draft || this.disabled()) return;

    const others: readonly Literal[] = this.literals().filter((item: Literal): boolean => item.id !== literal.id);

    if (!this.accept(literal.id, draft, others)) return;

    const written: Literal = writeLiteral(literal, draft, this.baseType());

    this.literals.set(this.literals().map((item: Literal): Literal => (item.id === literal.id ? written : item)));
    this.reset(literal.id, written);
  }

  protected add(focus: boolean = true, event?: Event): void {
    event?.preventDefault();
    const draft: LiteralDraft = this.draft(NEW_ROW);

    if (this.disabled() || !this.accept(NEW_ROW, draft, this.literals())) return;

    this.literals.set([...this.literals(), writeLiteral(undefined, draft, this.baseType())]);
    this.reset(NEW_ROW);

    if (focus) this.newName()?.nativeElement.focus();
  }

  protected reorder(event: OrderListReorderEvent<LiteralItem>): void {
    if (!this.reorderable()) return;

    const literals: Literal[] = [...this.literals()];

    literals.splice(event.previousIndex, 1);
    literals.splice(event.currentIndex, 0, event.item.literal);
    this.literals.set(literals);
  }

  protected requestRemoval(literal: Literal): void {
    if (!this.disabled()) this.removalId.set(literal.id);
  }

  protected confirmRemoval(): void {
    const literal: Literal | null = this.removal();

    this.removalId.set(null);

    if (!literal || this.disabled()) return;

    this.literals.set(this.literals().filter((item: Literal): boolean => item.id !== literal.id));
    this.forget(literal.id);
  }

  protected cancel(id: string, event?: Event, literal?: Literal): void {
    if (event && (this.drafts()[id] || this.error()?.id === id)) {
      event.preventDefault();
      event.stopPropagation();
    }

    this.reset(id, literal);
  }

  private reset(id: string, literal?: Literal): void {
    this.forget(id);
    const row: Element | null = this.element.nativeElement.querySelector(`[data-literal-row="${CSS.escape(id)}"]`);
    const [name, value]: (HTMLInputElement | undefined)[] = [...(row?.querySelectorAll('input') ?? [])];
    const shown: LiteralDraft = this.draft(id, literal);

    if (name) name.value = shown.name;

    if (value) value.value = literal ? shown.value : '';
  }

  private forget(id: string): void {
    this.drafts.update((drafts: Readonly<Record<string, LiteralDraft>>): Readonly<Record<string, LiteralDraft>> => {
      const { [id]: _removed, ...rest }: Readonly<Record<string, LiteralDraft>> = drafts;

      return rest;
    });

    if (this.error()?.id === id) this.error.set(null);
  }

  private accept(id: string, draft: LiteralDraft, others: readonly Literal[]): boolean {
    const issue: LiteralIssue | null = literalIssue(draft, others, this.rules(), this.baseType());

    this.error.set(issue ? { id, issue } : null);

    return !issue;
  }

  private setDraft(id: string, draft: LiteralDraft): void {
    this.drafts.update((drafts: Readonly<Record<string, LiteralDraft>>): Readonly<Record<string, LiteralDraft>> => ({
      ...drafts,
      [id]: draft,
    }));

    if (this.error()?.id === id) this.error.set(null);
  }
}
