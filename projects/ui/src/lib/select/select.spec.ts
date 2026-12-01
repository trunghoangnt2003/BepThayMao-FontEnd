import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BtmSelect, SelectOption } from './select';

const options: SelectOption[] = [
  { value: '', label: 'Tất cả' },
  { value: 'Paid', label: 'Đã thanh toán' },
  { value: 'Unpaid', label: 'Chưa thanh toán' },
];

@Component({
  imports: [BtmSelect, ReactiveFormsModule],
  template: `
    <label>Thanh toán <btm-select [options]="options" [(value)]="value" /></label>
    <btm-select ariaLabel="Trạng thái" [options]="options" [formControl]="control" />
  `,
})
class Probe {
  readonly options = options;
  readonly value = signal('');
  readonly control = new FormControl('Unpaid');
}

async function render() {
  const fixture = TestBed.createComponent(Probe);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const triggers = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
  const options = () => [...document.querySelectorAll<HTMLElement>('.sel__option')];
  return { fixture, probe: fixture.componentInstance, triggers, options };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('btm-select', () => {
  it('shows the selected label and a listbox of options when opened', async () => {
    const { fixture, triggers, options } = await render();
    expect(triggers[0]?.textContent).toContain('Tất cả');
    expect(triggers[0]?.getAttribute('aria-haspopup')).toBe('listbox');
    triggers[0]?.click();
    await fixture.whenStable();
    expect(triggers[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(options().map((o) => o.textContent.trim())).toEqual([
      'Tất cả',
      'Đã thanh toán',
      'Chưa thanh toán',
    ]);
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('picks an option, updates the two-way value and closes', async () => {
    const { fixture, probe, triggers, options } = await render();
    triggers[0]?.click();
    await fixture.whenStable();
    options()[1]?.click();
    await fixture.whenStable();
    expect(probe.value()).toBe('Paid');
    expect(triggers[0]?.textContent).toContain('Đã thanh toán');
    expect(triggers[0]?.getAttribute('aria-expanded')).toBe('false');
  });

  it('works as a form control and closes on Escape', async () => {
    const { fixture, probe, triggers, options } = await render();
    expect(triggers[1]?.textContent).toContain('Chưa thanh toán');
    expect(triggers[1]?.getAttribute('aria-label')).toBe('Trạng thái');
    triggers[1]?.click();
    await fixture.whenStable();
    options()[1]?.click();
    await fixture.whenStable();
    expect(probe.control.value).toBe('Paid');
    triggers[1]?.click();
    await fixture.whenStable();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(triggers[1]?.getAttribute('aria-expanded')).toBe('false');
  });
});
