import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  contentChildren,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  model,
  signal,
  TemplateRef,
  type InputSignal,
  type InputSignalWithTransform,
  type ModelSignal,
  type OnChanges,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { type LucideIconData } from '@lucide/angular';
import { Tab, Tabs } from '@sushi-kit/angular';

import { lucideMask } from '../../../../utils/lucide-mask';

/** A settings page definition; Sushi retains tab selection and keyboard navigation. */
@Directive({ selector: 'ng-template[noriSettingsTab]' })
export class SettingsTabDirective implements OnChanges {
  public readonly value: InputSignal<string> = input.required<string>();
  public readonly label: InputSignal<string> = input.required<string>();
  public readonly icon: InputSignal<LucideIconData | null> = input<LucideIconData | null>(null);
  public readonly preserveContent: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
  public readonly template: TemplateRef<unknown> = inject<TemplateRef<unknown>>(TemplateRef);
  public readonly ready: WritableSignal<boolean> = signal(false);

  public ngOnChanges(): void {
    this.ready.set(true);
  }
}

/** Optional grouped navigation for settings with a master-detail editor. */
@Directive({ selector: 'ng-template[noriSettingsSidebar]' })
export class SettingsSidebarDirective {
  public readonly template: TemplateRef<unknown> = inject<TemplateRef<unknown>>(TemplateRef);
}

/** Shared navigation frame for application and property settings. */
@Component({
  selector: 'nori-settings-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs, Tab, NgTemplateOutlet],
  templateUrl: './settings-layout.component.html',
  styleUrl: './settings-layout.component.scss',
})
export class SettingsLayoutComponent {
  public readonly menu: InputSignal<'application' | 'property' | 'custom'> = input<'application' | 'property' | 'custom'>(
    'application',
  );
  public readonly ariaLabel: InputSignal<string> = input.required<string>();
  public readonly value: ModelSignal<string> = model('');
  private readonly tabDefinitions: Signal<readonly SettingsTabDirective[]> = contentChildren(SettingsTabDirective);
  protected readonly tabs: Signal<readonly SettingsTabDirective[]> = computed((): SettingsTabDirective[] =>
    this.tabDefinitions().filter((tab: SettingsTabDirective): boolean => tab.ready()),
  );

  protected readonly sidebar: Signal<SettingsSidebarDirective | undefined> = contentChild(SettingsSidebarDirective);

  public constructor() {
    const element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);

    // Sushi currently accepts text labels only; apply icon masks after its headers render.
    afterRenderEffect((): void => {
      const list: HTMLElement | null = element.nativeElement.querySelector('[role="tablist"]');
      const headers: readonly HTMLElement[] = [...(list?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];

      this.tabs().forEach((tab: SettingsTabDirective, index: number): void => {
        const icon: LucideIconData | null = tab.icon();

        if (icon) headers[index]?.style.setProperty('--nori-settings-tab-icon', lucideMask(icon));
        else headers[index]?.style.removeProperty('--nori-settings-tab-icon');
      });
    });
    effect((): void => {
      const tabs: readonly SettingsTabDirective[] = this.tabs();
      const first: SettingsTabDirective | undefined = tabs[0];

      if (first && !tabs.some((tab: SettingsTabDirective): boolean => tab.value() === this.value())) {
        this.value.set(first.value());
      }
    });
  }
}
