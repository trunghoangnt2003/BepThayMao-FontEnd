import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HlmToaster, ToastService } from './toast';

@Component({
  imports: [HlmToaster],
  template: '<hlm-toaster />',
})
class Probe {
  readonly toasts = inject(ToastService);
}

describe('HlmToaster', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces a toast politely and removes it after four seconds', async () => {
    const fixture = TestBed.createComponent(Probe);
    await fixture.whenStable();
    vi.useFakeTimers();
    const el = fixture.nativeElement as HTMLElement;
    const region = el.querySelector('[role="status"]');
    expect(region?.getAttribute('aria-live')).toBe('polite');
    fixture.componentInstance.toasts.show('Đã lưu cơ sở');
    fixture.detectChanges();
    expect(region?.textContent).toContain('Đã lưu cơ sở');
    vi.advanceTimersByTime(3999);
    fixture.detectChanges();
    expect(region?.textContent).toContain('Đã lưu cơ sở');
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(region?.textContent).not.toContain('Đã lưu cơ sở');
  });

  it('closes a toast from its close button', async () => {
    const fixture = TestBed.createComponent(Probe);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.toasts.show('Đã lưu');
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('button[aria-label="Đóng thông báo"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('.toast')).toBeNull();
  });
});
