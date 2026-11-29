import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HlmBadge } from './badge/hlm-badge';
import { HlmCardImports } from './card/hlm-card';
import { HlmTableImports } from './table/hlm-table';
import { HlmToggleGroupImports } from './toggle-group/hlm-toggle-group';

@Component({
  imports: [HlmBadge, HlmCardImports, HlmTableImports, HlmToggleGroupImports],
  template: `
    <span hlmBadge [variant]="variant()">Chờ nhận</span>
    <section hlmCard>
      <div hlmCardHeader><h2 hlmCardTitle>Đơn</h2></div>
    </section>
    <div hlmTableContainer><table hlmTable [stack]="true"></table></div>
    <div hlmToggleGroup aria-label="Lọc">
      <button hlmToggleItem [pressed]="on()">Tất cả</button>
    </div>
  `,
})
class Probe {
  readonly variant = signal<'info' | 'danger'>('info');
  readonly on = signal(true);
}

describe('helm primitives', () => {
  it('renders badge variant, card parts, stacking table and pressed toggle', async () => {
    const fixture = TestBed.createComponent(Probe);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const badge = el.querySelector('.hlm-badge');
    expect(badge?.getAttribute('data-variant')).toBe('info');
    expect(el.querySelector('.hlm-card .hlm-card__header .hlm-card__title')).not.toBeNull();
    expect(el.querySelector('.hlm-table-wrap table.hlm-table.hlm-table--stack')).not.toBeNull();
    const group = el.querySelector('.hlm-tabs');
    expect(group?.getAttribute('role')).toBe('group');
    const item = el.querySelector('button.hlm-tabs__item');
    expect(item?.getAttribute('type')).toBe('button');
    expect(item?.getAttribute('aria-pressed')).toBe('true');

    fixture.componentInstance.variant.set('danger');
    fixture.componentInstance.on.set(false);
    await fixture.whenStable();
    expect(badge?.getAttribute('data-variant')).toBe('danger');
    expect(item?.getAttribute('aria-pressed')).toBe('false');
  });
});
