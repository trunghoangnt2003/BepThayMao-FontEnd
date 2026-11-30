// Adapted from @spartan-ng/cli 1.9.0 helm button (MIT); Chanh muối styling is owned here.
import { Directive, input } from '@angular/core';
import { BrnButton } from '@spartan-ng/brain/button';

export type HlmButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'danger';
/** `icon` là nút vuông chỉ chứa icon: luôn kèm `aria-label` hoặc chữ ẩn trực quan. */
export type HlmButtonSize = 'default' | 'sm' | 'lg' | 'icon';

@Directive({
  selector: 'button[hlmBtn], a[hlmBtn]',
  exportAs: 'hlmBtn',
  hostDirectives: [{ directive: BrnButton, inputs: ['disabled'] }],
  host: {
    class: 'btn',
    '[class.btn--primary]': "variant() === 'default'",
    '[class.btn--secondary]': "variant() === 'secondary'",
    '[class.btn--danger]': "variant() === 'danger'",
    '[class.btn--ghost]': "variant() === 'ghost'",
    '[class.btn--sm]': "size() === 'sm'",
    '[class.btn--lg]': "size() === 'lg'",
    '[class.btn--icon]': "size() === 'icon'",
  },
})
export class HlmButton {
  readonly variant = input<HlmButtonVariant>('default');
  readonly size = input<HlmButtonSize>('default');
}
