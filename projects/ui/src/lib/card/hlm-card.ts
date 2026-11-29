// Theo API helm card của @spartan-ng/cli 1.9.0 (MIT); kiểu dáng thuộc hệ thiết kế dự án (helm.css).
import { Directive } from '@angular/core';

/** Mặt thẻ tách một đối tượng khỏi nền. Không lồng thẻ trong thẻ. */
@Directive({ selector: '[hlmCard]', host: { '[class]': 'classes' } })
export class HlmCard {
  protected readonly classes = 'hlm-card';
}

@Directive({ selector: '[hlmCardHeader]', host: { '[class]': 'classes' } })
export class HlmCardHeader {
  protected readonly classes = 'hlm-card__header';
}

@Directive({ selector: '[hlmCardTitle]', host: { '[class]': 'classes' } })
export class HlmCardTitle {
  protected readonly classes = 'hlm-card__title';
}

@Directive({ selector: '[hlmCardDescription]', host: { '[class]': 'classes' } })
export class HlmCardDescription {
  protected readonly classes = 'hlm-card__desc';
}

@Directive({ selector: '[hlmCardContent]', host: { '[class]': 'classes' } })
export class HlmCardContent {
  protected readonly classes = 'hlm-card__content';
}

@Directive({ selector: '[hlmCardFooter]', host: { '[class]': 'classes' } })
export class HlmCardFooter {
  protected readonly classes = 'hlm-card__footer';
}

export const HlmCardImports = [
  HlmCard,
  HlmCardHeader,
  HlmCardTitle,
  HlmCardDescription,
  HlmCardContent,
  HlmCardFooter,
] as const;
