import { CdkListbox, CdkOption, ListboxValueChangeEvent } from '@angular/cdk/listbox';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  afterNextRender,
  Component,
  computed,
  contentChildren,
  ElementRef,
  forwardRef,
  inject,
  Injector,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Một lựa chọn của `btm-select`. */
export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

/** Giá trị lựa chọn luôn là chuỗi: số (như chatId) đổi sang chuỗi, null/undefined là rỗng. */
function toOptionValue(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

/** Một lựa chọn khai báo trong template: `<btm-option value="…">Nhãn</btm-option>`, như `<option>`. */
@Component({ selector: 'btm-option', template: '<ng-content />', host: { hidden: '' } })
export class BtmOption {
  readonly value = input('', { transform: toOptionValue });
  /** Nhãn hiển thị; bỏ trống thì lấy chữ bên trong thẻ. */
  readonly label = input('');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  text(): string {
    return this.label() || this.host.nativeElement.textContent.trim();
  }
}

const POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
];

/**
 * Select dùng chung thay `<select>` gốc: nút kích hoạt + danh sách nổi (CDK listbox: bàn phím, ARIA).
 * Đặt trong `<label>` để có tên; dùng `[(value)]` hoặc formControlName.
 */
@Component({
  selector: 'btm-select',
  imports: [CdkOverlayOrigin, CdkConnectedOverlay, CdkListbox, CdkOption],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => BtmSelect), multi: true },
  ],
  template: `
    <button
      #trigger
      type="button"
      class="sel__trigger"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      aria-haspopup="listbox"
      [id]="inputId()"
      [attr.aria-label]="ariaLabel() || null"
      [attr.aria-expanded]="open()"
      [disabled]="isDisabled()"
      (click)="toggle()"
      (keydown.arrowDown)="show($event)"
      (keydown.arrowUp)="show($event)"
    >
      <span class="sel__value" [class.sel__value--empty]="!selected()">{{
        selected()?.label ?? placeholder()
      }}</span>
      <svg class="sel__chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 10l5 5 5-5" />
      </svg>
    </button>
    <!-- btm-option (ẩn) chỉ khai báo lựa chọn; danh sách hiển thị nằm trong overlay. -->
    <ng-content />
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayMinWidth]="width()"
      (overlayOutsideClick)="close(false)"
      (overlayKeydown)="onOverlayKey($event)"
      (detach)="close(false)"
    >
      <ul
        #list
        cdkListbox
        class="sel__list"
        [cdkListboxValue]="[value()]"
        (cdkListboxValueChange)="pick($event)"
      >
        @for (option of items(); track option.value) {
          <li class="sel__option" [cdkOption]="option.value">
            <span>{{ option.label }}</span>
            <svg class="sel__check" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7" />
            </svg>
          </li>
        }
      </ul>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .sel__trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-xs);
      width: 100%;
      min-height: var(--control-h);
      padding: 0 10px 0 12px;
      border: var(--rule-hair) solid var(--color-rule-2, var(--color-rule));
      border-radius: var(--radius-control);
      background: var(--color-paper);
      color: var(--color-ink);
      font: inherit;
      font-size: var(--text-sm);
      text-align: left;
      cursor: pointer;
      box-shadow: var(--shadow-card);
      transition:
        border-color var(--dur-micro) var(--ease-out),
        box-shadow var(--dur-micro) var(--ease-out);
    }
    .sel__trigger:hover:not(:disabled) {
      border-color: var(--color-muted);
    }
    .sel__trigger:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    .sel__trigger[aria-expanded='true'] {
      border-color: var(--color-ink-2);
    }
    .sel__trigger:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .sel__value {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sel__value--empty {
      color: var(--color-muted);
    }
    .sel__chevron,
    .sel__check {
      flex: none;
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sel__chevron {
      color: var(--color-muted);
      transition: transform var(--dur-micro) var(--ease-out);
    }
    .sel__trigger[aria-expanded='true'] .sel__chevron {
      transform: rotate(180deg);
    }
    .sel__list {
      display: grid;
      flex: 1 1 auto;
      box-sizing: border-box;
      gap: 1px;
      max-height: min(320px, 50vh);
      margin: 0;
      padding: 4px;
      overflow-y: auto;
      list-style: none;
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-control);
      background: var(--color-paper);
      color: var(--color-ink);
      font-size: var(--text-sm);
      box-shadow: var(--shadow-pop);
      animation: sel-in var(--dur-micro) var(--ease-out);
    }
    .sel__list:focus-visible {
      outline: none;
    }
    .sel__option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
      min-height: 36px;
      padding: 0 10px;
      border-radius: var(--radius-item, 6px);
      cursor: pointer;
    }
    .sel__option:hover,
    .sel__option.cdk-option-active {
      background: var(--color-paper-3);
    }
    .sel__option .sel__check {
      visibility: hidden;
    }
    .sel__option[aria-selected='true'] {
      font-weight: 600;
    }
    .sel__option[aria-selected='true'] .sel__check {
      visibility: visible;
    }
    @keyframes sel-in {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
    }
    @media (max-width: 47.99rem) {
      .sel__option {
        min-height: 44px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sel__list {
        animation: none;
      }
      .sel__chevron,
      .sel__trigger {
        transition: none;
      }
    }
  `,
})
export class BtmSelect implements ControlValueAccessor {
  readonly options = input<readonly SelectOption[]>([]);
  readonly value = model('');
  readonly placeholder = input('Chọn');
  readonly ariaLabel = input('');
  readonly disabled = input(false);
  /** id của nút kích hoạt, cho `<label for>`. */
  readonly inputId = input(`btm-select-${String(++nextId)}`);
  private readonly children = contentChildren(BtmOption);
  protected readonly items = computed<readonly SelectOption[]>(() =>
    this.options().length > 0
      ? this.options()
      : this.children().map((child) => ({ value: child.value(), label: child.text() })),
  );

  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);
  protected readonly width = signal(0);
  private readonly formDisabled = signal(false);
  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());
  protected readonly selected = computed(() =>
    this.items().find((option) => option.value === this.value()),
  );
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly injector = inject(Injector);
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected toggle(): void {
    if (this.open()) this.close(true);
    else this.show();
  }

  protected show(event?: Event): void {
    event?.preventDefault();
    if (this.isDisabled()) return;
    this.width.set(this.trigger().nativeElement.getBoundingClientRect().width);
    this.open.set(true);
    afterNextRender(() => this.list()?.nativeElement.focus(), { injector: this.injector });
  }

  protected close(refocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    this.onTouched();
    if (refocus) this.trigger().nativeElement.focus();
  }

  protected pick(event: ListboxValueChangeEvent<string>): void {
    const next = event.value.at(0);
    if (next !== undefined && next !== this.value()) {
      this.value.set(next);
      this.onChange(next);
    }
    this.close(true);
  }

  protected onOverlayKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      this.close(event.key === 'Escape');
    }
  }

  writeValue(value: unknown): void {
    this.value.set(toOptionValue(value));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.formDisabled.set(disabled);
  }
}

let nextId = 0;
