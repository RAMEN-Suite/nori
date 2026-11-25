import { Component, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsLayoutComponent, SettingsTabDirective } from './settings-layout.component';
import { SettingsPageComponent } from './settings-page.component';

@Component({
  imports: [SettingsLayoutComponent, SettingsTabDirective, SettingsPageComponent],
  template: `
    <nori-settings-layout menu="property" ariaLabel="Property settings" value="general">
      <ng-template noriSettingsTab value="general" label="General" preserveContent>
        <nori-settings-page>
          <input aria-label="Description" />
          <footer noriSettingsActions><button type="button">Reset</button></footer>
        </nori-settings-page>
      </ng-template>
      @if (showRules()) {
        <ng-template noriSettingsTab value="rules" label="Rules"><p>Value rules</p></ng-template>
      }
    </nori-settings-layout>
  `,
})
class TestSettings {
  public readonly showRules: WritableSignal<boolean> = signal(true);
}

beforeEach((): void => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      public readonly observe: ReturnType<typeof vi.fn> = vi.fn();
      public readonly disconnect: ReturnType<typeof vi.fn> = vi.fn();
      public readonly unobserve: ReturnType<typeof vi.fn> = vi.fn();
    },
  );
});
afterEach((): void => {
  vi.unstubAllGlobals();
});

it('preserves the form across tab switches and keeps actions outside the scroll area', async (): Promise<void> => {
  const fixture: ComponentFixture<TestSettings> = TestBed.createComponent(TestSettings);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const input: HTMLInputElement | null = host.querySelector('input');
  if (!input) throw new Error('Settings form missing');
  input.value = 'Unsaved text';
  const tabs: NodeListOf<HTMLButtonElement> = host.querySelectorAll('[role=tab]');
  tabs[1]?.click();
  await fixture.whenStable();
  expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
  tabs[0]?.click();
  await fixture.whenStable();
  expect(host.querySelector('input')).toBe(input);
  expect(input.value).toBe('Unsaved text');
  expect(host.querySelector('.settings-scroll footer')).toBeNull();
  expect(host.querySelector('.settings-page > footer button')?.textContent).toBe('Reset');
});

it('updates the available tabs when a conditional settings section disappears', async (): Promise<void> => {
  const fixture: ComponentFixture<TestSettings> = TestBed.createComponent(TestSettings);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.querySelectorAll('[role=tab]')).toHaveLength(2);
  host.querySelectorAll<HTMLButtonElement>('[role=tab]')[1]?.click();
  await fixture.whenStable();
  fixture.componentInstance.showRules.set(false);
  await fixture.whenStable();
  expect(host.querySelectorAll('[role=tab]')).toHaveLength(1);
  expect(host.querySelector('[role=tab]')?.getAttribute('aria-selected')).toBe('true');
});
