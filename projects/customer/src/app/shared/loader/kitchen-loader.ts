import { isPlatformBrowser } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, PLATFORM_ID, signal } from '@angular/core';

const STEPS = ['Đang đồ xôi…', 'Đang thêm nhân…', 'Sắp xong rồi…'] as const;

/**
 * Loader mây như ý liên hoàn (hoạ tiết cung đình Huế): đường nền mây vẽ trước, năm vân xoắn cuộn lần lượt
 * từ trái sang phải, rồi đuôi mây vút lên; giữ một nhịp, mờ đi và lặp lại. Màu lấy từ --loader-ink (mặc định
 * màu nhấn), nên dùng được trên nền sáng lẫn nền cacao. Hình chỉ trang trí (aria-hidden); trình đọc màn hình
 * nghe nhãn qua role="status". Khi giảm chuyển động, hình đứng yên và hiện đủ nét.
 */
@Component({
  selector: 'cus-kitchen-loader',
  host: { role: 'status', '[class.compact]': "size() === 'sm'" },
  template: `
    <svg viewBox="0 0 260 150" aria-hidden="true" focusable="false">
      <g class="cloud">
        <g class="curls">
          <path
            class="v0"
            pathLength="100"
            d="M58 128Q90 142 124 130Q160 142 198 124Q216 114 214 98"
          />
          <path
            class="v1"
            pathLength="100"
            d="M58 128L64.6 126.8L70.6 124.1L75.8 120.3L79.9 115.5L82.8 110L84.4 104L84.6 98L83.4 92.2L81 86.9L77.6 82.4L73.3 78.8L68.5 76.3L63.3 75L58 74.9L53 75.9L48.4 78L44.5 81.1L41.5 84.8L39.4 89L38.3 93.5L38.3 98L39.3 102.3L41.1 106.1L43.8 109.4L46.9 111.9L50.5 113.5L54.3 114.3L58 114.3L61.5 113.4L64.6 111.8L67.2 109.6L69.2 106.9L70.4 104L71 101L70.8 98L70 95.3L68.7 92.9L66.9 90.9L64.8 89.5L62.5 88.7L60.2 88.4L58 88.6L56 89.3L54.4 90.4L53.1 91.8L52.2 93.4L51.8 95L51.7 96.6L52.1 98L52.7 99.2L53.5 100.2L54.5 100.8L55.5 101.1L56.5 101.1L57.3 100.9L58 100.5"
          />
          <path
            class="v2"
            pathLength="100"
            d="M85 80L85.8 75.8L87.5 72L89.9 68.8L93 66.2L96.5 64.4L100.2 63.4L104 63.4L107.6 64.1L110.9 65.6L113.7 67.8L116 70.5L117.5 73.5L118.3 76.7L118.3 80L117.6 83.1L116.3 85.9L114.4 88.3L112.1 90.1L109.5 91.4L106.7 92L104 91.9L101.4 91.3L99.1 90.1L97.2 88.5L95.7 86.6L94.8 84.4L94.3 82.2L94.4 80L95 77.9L96 76.1L97.3 74.7L98.9 73.6L100.6 72.9L102.3 72.6L104 72.8L105.5 73.3L106.8 74.1L107.9 75.1L108.6 76.3L109 77.6L109.1 78.8L108.9 80L108.4 81L107.8 81.8L107 82.4L106.2 82.7L105.4 82.9L104.6 82.8L104 82.5"
          />
          <path
            class="v3"
            pathLength="100"
            d="M124 130L128.8 129.1L133.2 127.1L137 124.3L140 120.7L142 116.7L143.1 112.4L143.2 108L142.3 103.8L140.6 100L138.1 96.8L135 94.2L131.5 92.5L127.7 91.6L124 91.6L120.4 92.4L117.2 93.9L114.5 96.1L112.4 98.7L111 101.7L110.3 104.9L110.4 108L111.1 110.9L112.4 113.6L114.3 115.8L116.5 117.4L118.9 118.5L121.5 119L124 118.9L126.3 118.2L128.4 117.1L130 115.6L131.2 113.8L132 111.8L132.3 109.9L132.1 108L131.5 106.3L130.6 104.8L129.4 103.7L128 102.9L126.6 102.5L125.3 102.5L124 102.7L122.9 103.2L122.1 104L121.4 104.8L121.1 105.7L121 106.6L121.2 107.4L121.5 108"
          />
          <path
            class="v4"
            pathLength="100"
            d="M149.5 95.5L148.2 91.5L147.7 87.4L148.2 83.3L149.6 79.6L151.7 76.2L154.5 73.6L157.7 71.6L161.2 70.4L164.8 70.1L168.3 70.5L171.6 71.8L174.4 73.6L176.7 76.1L178.4 78.9L179.3 81.9L179.6 85L179.1 88L178 90.7L176.4 93.1L174.3 95L172 96.3L169.4 97.1L166.8 97.2L164.4 96.8L162.1 95.9L160.2 94.5L158.7 92.7L157.7 90.8L157.2 88.7L157.1 86.7L157.5 84.7L158.3 83L159.5 81.6L160.9 80.5L162.4 79.8L164 79.4L165.5 79.5L166.9 79.9L168.1 80.5L169.1 81.4L169.8 82.5L170.2 83.6L170.3 84.7L170.2 85.7L169.8 86.6L169.3 87.3L168.6 87.8L167.9 88.1L167.3 88.2"
          />
          <path
            class="v5"
            pathLength="100"
            d="M206 121.9L208.7 119.5L210.7 116.7L212 113.5L212.5 110.2L212.4 106.9L211.4 103.9L209.9 101.1L207.8 98.9L205.4 97.2L202.7 96.1L199.9 95.7L197.1 95.9L194.5 96.7L192.3 98L190.4 99.8L189 101.9L188.2 104.2L187.9 106.5L188.1 108.7L188.9 110.8L190 112.6L191.5 114.1L193.2 115.1L195 115.7L196.8 115.9L198.6 115.6L200.2 115L201.5 114.1L202.5 112.9L203.3 111.6L203.6 110.2L203.7 108.9L203.4 107.6L202.8 106.5L202.1 105.6L201.2 105L200.3 104.6L199.4 104.5L198.5 104.6L197.8 104.9L197.2 105.3L196.8 105.8"
          />
        </g>
        <path
          class="tail"
          d="M65.8 76.9L67.8 72.6L70 69.3L72.7 66.4L75.9 64L79.6 61.9L83.8 60.1L88.4 58.5L93.5 57.3L99 56.3L104.8 55.5L110.8 54.8L117.1 54.2L123.5 53.7L130 53.1L136.6 52.4L143.2 51.5L149.9 50.4L156.4 49.1L162.9 47.4L169.1 45.3L173.8 43.5L178.5 41.8L183.1 40L187.7 38.3L192.2 36.6L196.6 34.9L201 33.2L205.3 31.5L209.6 29.8L213.9 28.1L218.1 26.4L222.2 24.7L226.4 23L230.4 21.2L234.5 19.4L238.5 17.6L242.4 15.8L246.3 13.9L250.2 12L254 10L254 10L250 11.6L246 13.1L241.9 14.6L237.8 16.1L233.7 17.6L229.6 19L225.4 20.4L221.2 21.8L216.9 23.2L212.6 24.6L208.3 26L203.9 27.4L199.4 28.7L195 30.1L190.4 31.5L185.8 32.9L181.2 34.3L176.5 35.8L171.7 37.2L166.9 38.7L160.9 40.4L154.9 41.7L148.6 42.6L142.3 43.4L135.8 43.9L129.3 44.3L122.9 44.6L116.4 44.8L110 45.1L103.7 45.5L97.6 46.1L91.6 46.9L85.8 47.9L80.1 49.4L74.7 51.4L69.6 53.9L64.9 57.2L60.6 61.2L57 66L54.2 71.1Z"
        />
      </g>
    </svg>
    <span class="label">{{ text() }}</span>
    <span class="brand">Bếp Thầy Mao</span>
  `,
  styles: `
    :host {
      --ink: var(--loader-ink, var(--color-accent));
      --cycle: 3.8s;
      display: grid;
      justify-items: center;
      gap: 6px;
      padding: var(--space-md);
      color: var(--ink);
    }
    svg {
      width: 200px;
      height: auto;
      overflow: visible;
    }
    :host(.compact) svg {
      width: 104px;
    }
    :host(.compact) .brand {
      display: none;
    }
    .curls path {
      fill: none;
      stroke: var(--ink);
      stroke-width: 7;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 100 110;
      animation: var(--cycle) cubic-bezier(0.65, 0, 0.35, 1) infinite;
    }
    .curls .v0 {
      animation-name: draw-base;
    }
    .curls .v1 {
      animation-name: draw-1;
    }
    .curls .v2 {
      animation-name: draw-2;
    }
    .curls .v3 {
      animation-name: draw-3;
    }
    .curls .v4 {
      animation-name: draw-4;
    }
    .curls .v5 {
      animation-name: draw-5;
    }
    .tail {
      fill: var(--ink);
      animation: sweep var(--cycle) cubic-bezier(0.65, 0, 0.35, 1) infinite;
    }
    .cloud {
      animation: breathe var(--cycle) linear infinite;
    }
    .label {
      font-family: var(--font-accent);
      font-style: italic;
      font-weight: 600;
      font-size: 1.375rem;
      letter-spacing: 0;
      color: var(--ink);
    }
    :host(.compact) .label {
      font-size: 1.125rem;
    }
    .brand {
      font-size: 0.625rem;
      font-weight: var(--weight-strong);
      letter-spacing: 0.32em;
      text-transform: uppercase;
      opacity: 0.7;
    }
    @keyframes draw-base {
      0% {
        stroke-dashoffset: 101;
      }
      20%,
      100% {
        stroke-dashoffset: 0;
      }
    }
    @keyframes draw-1 {
      0%,
      4% {
        stroke-dashoffset: 101;
      }
      26%,
      100% {
        stroke-dashoffset: 0;
      }
    }
    @keyframes draw-2 {
      0%,
      12% {
        stroke-dashoffset: 101;
      }
      32%,
      100% {
        stroke-dashoffset: 0;
      }
    }
    @keyframes draw-3 {
      0%,
      18% {
        stroke-dashoffset: 101;
      }
      38%,
      100% {
        stroke-dashoffset: 0;
      }
    }
    @keyframes draw-4 {
      0%,
      26% {
        stroke-dashoffset: 101;
      }
      46%,
      100% {
        stroke-dashoffset: 0;
      }
    }
    @keyframes draw-5 {
      0%,
      32% {
        stroke-dashoffset: 101;
      }
      50%,
      100% {
        stroke-dashoffset: 0;
      }
    }
    @keyframes sweep {
      0%,
      40% {
        clip-path: inset(0 100% 0 0);
      }
      66%,
      100% {
        clip-path: inset(0 0 0 0);
      }
    }
    @keyframes breathe {
      0%,
      84% {
        opacity: 1;
      }
      94%,
      100% {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .curls path,
      .tail,
      .cloud {
        animation: none;
      }
    }
  `,
})
export class KitchenLoader {
  /** Nhãn cố định; bỏ trống thì đổi lần lượt các bước nấu. */
  readonly label = input<string>('');
  readonly size = input<'sm' | 'lg'>('lg');
  private readonly step = signal(0);
  protected readonly text = computed(() => this.label() || STEPS[this.step() % STEPS.length]);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const timer = setInterval(() => {
      this.step.update((value) => value + 1);
    }, 1600);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
    });
  }
}
