import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BtmAlert } from './alert';
import { BtmEmptyState } from './empty-state';
import { BtmPageHeader } from './page-header';
import { BtmSkeleton } from './skeleton';
import { BtmStatCard } from './stat-card';

@Component({
  imports: [BtmPageHeader, BtmStatCard, BtmEmptyState, BtmSkeleton, BtmAlert],
  template: `
    <btm-page-header heading="Đơn hàng" [description]="description()">
      <button actions type="button">Xuất</button>
    </btm-page-header>
    <btm-stat-card
      label="Đã thanh toán"
      value="89%"
      [hint]="hint()"
      [progress]="progress()"
      progressLabel="118 trên 132 đơn đã thanh toán"
    />
    <btm-empty-state heading="Chưa có món nào" body="Thêm món đầu tiên để khách đặt được.">
      <button action type="button">Thêm món</button>
    </btm-empty-state>
    <btm-skeleton width="40%" height="14px" />
    <btm-alert [tone]="tone()" heading="Không tải được đơn hàng">Thử lại sau ít phút.</btm-alert>
  `,
})
class Probe {
  readonly description = signal<string | undefined>('Đơn của hôm nay');
  readonly hint = signal<string | undefined>('118 trên 132 đơn');
  readonly progress = signal<number | undefined>(89);
  readonly tone = signal<'danger' | 'warning' | 'info'>('danger');
}

async function render(): Promise<{ el: HTMLElement; probe: Probe; settle: () => Promise<void> }> {
  const fixture = TestBed.createComponent(Probe);
  await fixture.whenStable();
  return {
    el: fixture.nativeElement as HTMLElement,
    probe: fixture.componentInstance,
    settle: () => fixture.whenStable(),
  };
}

function text(root: Element | null, selector: string): string | undefined {
  return root?.querySelector(selector)?.textContent.trim();
}

describe('BtmPageHeader', () => {
  it('renders one focusable h1, the description and projected actions', async () => {
    const { el, probe, settle } = await render();
    const header = el.querySelector('btm-page-header');
    const h1 = header?.querySelector('h1');
    expect(h1?.textContent.trim()).toBe('Đơn hàng');
    expect(h1?.getAttribute('tabindex')).toBe('-1');
    expect(header?.querySelector('p')?.textContent.trim()).toBe('Đơn của hôm nay');
    expect(header?.querySelector('button')?.textContent).toBe('Xuất');
    probe.description.set(undefined);
    await settle();
    expect(header?.querySelector('p')).toBeNull();
  });
});

describe('BtmStatCard', () => {
  it('shows label, value, hint and a labelled progress bar', async () => {
    const { el } = await render();
    const card = el.querySelector('btm-stat-card');
    expect(text(card, '.stat__label')).toBe('Đã thanh toán');
    expect(text(card, '.stat__value')).toBe('89%');
    expect(text(card, '.stat__hint')).toBe('118 trên 132 đơn');
    const bar = card?.querySelector('[role="img"]');
    expect(bar?.getAttribute('aria-label')).toBe('118 trên 132 đơn đã thanh toán');
    expect(bar?.querySelector<HTMLElement>('.stat__fill')?.style.width).toBe('89%');
  });

  it('clamps progress to 0..100 and hides absent parts', async () => {
    const { el, probe, settle } = await render();
    const card = el.querySelector('btm-stat-card');
    probe.progress.set(140);
    await settle();
    expect(card?.querySelector<HTMLElement>('.stat__fill')?.style.width).toBe('100%');
    probe.progress.set(-5);
    await settle();
    expect(card?.querySelector<HTMLElement>('.stat__fill')?.style.width).toBe('0%');
    probe.progress.set(undefined);
    probe.hint.set(undefined);
    await settle();
    expect(card?.querySelector('[role="img"]')).toBeNull();
    expect(card?.querySelector('.stat__hint')).toBeNull();
  });
});

describe('BtmEmptyState', () => {
  it('names what belongs here and offers the one action', async () => {
    const { el } = await render();
    const empty = el.querySelector('btm-empty-state');
    expect(empty?.querySelector('h2')?.textContent.trim()).toBe('Chưa có món nào');
    expect(empty?.textContent).toContain('Thêm món đầu tiên để khách đặt được.');
    expect(empty?.querySelector('button')?.textContent).toBe('Thêm món');
  });
});

describe('BtmSkeleton', () => {
  it('is hidden from assistive tech and takes the given size', async () => {
    const { el } = await render();
    const skeleton = el.querySelector<HTMLElement>('btm-skeleton');
    expect(skeleton?.getAttribute('aria-hidden')).toBe('true');
    expect(skeleton?.style.width).toBe('40%');
    expect(skeleton?.style.height).toBe('14px');
  });
});

describe('BtmAlert', () => {
  it('announces danger as an alert and other tones as status', async () => {
    const { el, probe, settle } = await render();
    const alert = el.querySelector('btm-alert');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.getAttribute('data-tone')).toBe('danger');
    expect(alert?.textContent).toContain('Không tải được đơn hàng');
    expect(alert?.textContent).toContain('Thử lại sau ít phút.');
    probe.tone.set('info');
    await settle();
    expect(alert?.getAttribute('role')).toBe('status');
  });
});
