import { Component, signal, type WritableSignal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { expect, it } from 'vitest';

import { EmptyStateComponent } from './empty-state.component';

@Component({
  imports: [EmptyStateComponent],
  template:
    '<nori-empty-state message="No matches" hint="Try another query" [compact]="compact()"><span emptyStateIcon>Icon</span></nori-empty-state>',
})
class EmptyStateHost {
  public readonly compact: WritableSignal<boolean> = signal(false);
}

it('keeps the message and hint when the compact variant hides its projected icon', async (): Promise<void> => {
  const fixture: ComponentFixture<EmptyStateHost> = TestBed.createComponent(EmptyStateHost);

  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;

  expect(host.querySelector('[role="status"]')?.textContent).toContain('No matches');
  expect(host.querySelector('[emptyStateIcon]')).not.toBeNull();
  fixture.componentInstance.compact.set(true);
  await fixture.whenStable();

  expect(host.querySelector('[emptyStateIcon]')).toBeNull();
  expect(host.textContent).toContain('No matches');
  expect(host.textContent).toContain('Try another query');
});
