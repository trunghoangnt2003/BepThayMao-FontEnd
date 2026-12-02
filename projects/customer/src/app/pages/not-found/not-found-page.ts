import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@bepthaymao/ui';
import { PageMeta } from '../../shared/seo/page-meta';

@Component({
  selector: 'cus-not-found-page',
  imports: [HlmButton, RouterLink],
  template: `
    <section class="nf-stage" aria-labelledby="nf-title">
      <!-- Flanking geometric & culinary constellation motifs (layout inspired, brand-toned) -->
      <svg class="nf-motif nf-motif--left" viewBox="0 0 180 220" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <path d="M36 22v14M29 29h14" />
          <circle cx="132" cy="48" r="6" />
          <path d="M56 96l34-18 32 16 20 34-18 38-42 6-26-34z" stroke-dasharray="5 5" />
          <circle cx="56" cy="96" r="4.5" fill="var(--color-paper)" />
          <circle cx="90" cy="78" r="4.5" fill="var(--color-paper)" />
          <circle cx="122" cy="94" r="4.5" fill="var(--color-paper)" />
          <circle cx="142" cy="128" r="4.5" fill="var(--color-paper)" />
          <circle cx="124" cy="166" r="4.5" fill="var(--color-paper)" />
          <circle cx="82" cy="172" r="4.5" fill="var(--color-paper)" />
          <circle cx="56" cy="138" r="4.5" fill="var(--color-paper)" />
          <polygon points="150,188 164,196 152,208" />
        </g>
      </svg>

      <svg class="nf-motif nf-motif--right" viewBox="0 0 180 220" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <path d="M138 24v14M131 31h14" />
          <circle cx="42" cy="52" r="7" />
          <path d="M48 112l26-34 38 8 30 32-16 38-44 10z" stroke-dasharray="5 5" />
          <circle cx="48" cy="112" r="4.5" fill="var(--color-paper)" />
          <circle cx="74" cy="78" r="4.5" fill="var(--color-paper)" />
          <circle cx="112" cy="86" r="4.5" fill="var(--color-paper)" />
          <circle cx="142" cy="118" r="4.5" fill="var(--color-paper)" />
          <circle cx="126" cy="156" r="4.5" fill="var(--color-paper)" />
          <circle cx="82" cy="166" r="4.5" fill="var(--color-paper)" />
          <circle cx="54" cy="196" r="5.5" />
          <polygon points="28,154 42,148 38,164" />
        </g>
      </svg>

      <div class="nf-center">
        <!-- Centerpiece: Steaming Bếp Thầy Mao sticky-rice bowl over halftone aura -->
        <div class="nf-art" aria-hidden="true">
          <svg class="nf-illustration" viewBox="0 0 320 220" fill="none">
            <defs>
              <pattern
                id="nf-halftone"
                x="0"
                y="0"
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="3" cy="3" r="1.6" fill="var(--fd-gold)" opacity="0.45" />
              </pattern>
            </defs>

            <!-- Halftone dot circle aura (offset right like reference) -->
            <circle cx="188" cy="92" r="68" fill="url(#nf-halftone)" />

            <!-- Subtle floating accent marks -->
            <circle
              cx="64"
              cy="64"
              r="5"
              stroke="var(--fd-red)"
              stroke-width="1.5"
              opacity="0.45"
            />
            <path
              d="M254 46v10M249 51h10"
              stroke="var(--fd-red)"
              stroke-width="1.6"
              stroke-linecap="round"
              opacity="0.55"
            />
            <circle
              cx="258"
              cy="138"
              r="4"
              stroke="var(--fd-gold)"
              stroke-width="1.6"
              opacity="0.7"
            />

            <!-- Rising steam wisps -->
            <g class="nf-steam" stroke="var(--fd-red)" stroke-width="2" stroke-linecap="round">
              <path d="M126 74c-6-10 6-18 0-28" opacity="0.5" />
              <path d="M158 66c-6-12 7-20 0-32" opacity="0.7" />
              <path d="M190 74c-5-10 6-18 0-28" opacity="0.5" />
            </g>

            <!-- Chopsticks resting across the bowl -->
            <path
              d="M94 96L224 72M102 106L230 84"
              stroke="var(--fd-on-gold)"
              stroke-width="3"
              stroke-linecap="round"
            />

            <!-- Golden sticky rice mound -->
            <path
              d="M96 112c6-24 28-36 62-36s56 12 62 36H96z"
              fill="var(--fd-gold)"
              stroke="var(--fd-red)"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M124 96c6-6 18-8 28-6M168 94c8 1 16 4 22 9"
              stroke="var(--color-paper-2)"
              stroke-width="2"
              stroke-linecap="round"
              opacity="0.75"
            />

            <!-- Lacquer burgundy bowl (faceted geometric style echoing reference) -->
            <path
              d="M84 112h148l-16 42c-6 14-26 22-58 22s-52-8-58-22l-16-42z"
              fill="var(--color-paper-2)"
              stroke="var(--fd-red)"
              stroke-width="2.2"
              stroke-linejoin="round"
            />
            <path
              d="M92 132h132l-10 22c-6 13-25 22-56 22s-50-9-56-22l-10-22z"
              fill="var(--fd-red)"
              opacity="0.92"
            />
            <!-- Geometric bowl facets -->
            <path
              d="M122 112l8 62M158 112v64M194 112l-8 62"
              stroke="var(--fd-red)"
              stroke-width="1.4"
              opacity="0.45"
            />
            <!-- Bowl foot -->
            <path
              d="M128 176h60l-5 10h-50l-5-10z"
              fill="var(--fd-gold)"
              stroke="var(--fd-red)"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <!-- Searching beams below bowl -->
            <path
              d="M132 194l-8 20M158 194v22M184 194l8 20"
              stroke="var(--fd-red)"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-dasharray="4 5"
              opacity="0.45"
            />
          </svg>
        </div>

        <h1 id="nf-title" tabindex="-1">404 — Không tìm thấy trang</h1>
        <p class="nf-sub">
          Bếp tìm khắp nơi rồi mà chưa thấy trang bạn cần. Đường dẫn có thể đã sai hoặc vừa được
          chuyển sang địa chỉ mới.
        </p>

        <div class="nf-actions">
          <a hlmBtn routerLink="/dat-mon">Đặt món ngay</a>
          <a hlmBtn variant="outline" href="/co-so">Xem các cơ sở</a>
          <a hlmBtn variant="ghost" routerLink="/tra-don">Tra cứu đơn</a>
        </div>
      </div>

      <!-- Soft layered steam/cloud bottom edge transitioning cleanly to footer -->
      <svg class="nf-clouds" viewBox="0 0 1440 96" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 96V64c38-22 92-18 126 6 24-28 74-30 104-4 32-34 94-34 128 2 28-22 76-20 102 4 38-36 108-34 144 4 26-24 74-24 100 0 38-38 112-38 150 2 28-26 80-26 108 0 34-34 98-34 132 2 28-24 78-24 104 2 34-26 92-24 142 8v10H0z"
          fill="var(--fd-tile)"
          opacity="0.7"
        />
        <path
          d="M0 96V76c44-18 98-14 132 8 28-22 76-22 104 0 40-30 104-28 140 4 30-18 76-16 102 4 44-30 116-28 154 4 30-20 78-18 106 2 44-32 118-30 156 4 32-22 84-20 112 2 40-28 106-26 142 4 32-18 78-16 106 4 36-20 92-16 126 6v-12z"
          fill="var(--color-paper-2)"
        />
      </svg>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .nf-stage {
      position: relative;
      overflow: hidden;
      display: grid;
      place-items: center;
      min-height: clamp(460px, 68vh, 660px);
      padding: clamp(32px, 6vh, 64px) var(--space-md) clamp(88px, 12vh, 124px);
      background:
        radial-gradient(
          circle at 50% 38%,
          color-mix(in oklch, var(--fd-tile) 85%, transparent) 0%,
          transparent 62%
        ),
        var(--color-paper);
      text-align: center;
    }
    .nf-center {
      position: relative;
      z-index: 2;
      display: grid;
      justify-items: center;
      gap: var(--space-sm);
      max-width: 600px;
    }
    .nf-art {
      width: min(300px, 76vw);
      margin-bottom: var(--space-xs);
    }
    .nf-illustration {
      display: block;
      width: 100%;
      height: auto;
      animation: nf-float 5.5s ease-in-out infinite;
    }
    .nf-steam path {
      animation: nf-steam-rise 3.4s ease-in-out infinite;
    }
    .nf-steam path:nth-child(2) {
      animation-delay: 0.6s;
    }
    .nf-steam path:nth-child(3) {
      animation-delay: 1.2s;
    }
    .nf-motif {
      position: absolute;
      top: 50%;
      width: clamp(130px, 16vw, 200px);
      height: auto;
      color: var(--fd-red);
      opacity: 0.28;
      transform: translateY(-54%);
      pointer-events: none;
      z-index: 1;
    }
    .nf-motif--left {
      left: clamp(16px, 5vw, 72px);
    }
    .nf-motif--right {
      right: clamp(16px, 5vw, 72px);
    }
    h1 {
      margin: 0;
      color: var(--fd-red);
      font: 700 clamp(1.75rem, 4vw, 2.5rem) / 1.18 var(--font-food-heading);
      letter-spacing: -0.015em;
      outline: none;
    }
    h1:focus-visible {
      outline: 2px solid var(--fd-red);
      outline-offset: 6px;
      border-radius: 8px;
    }
    .nf-sub {
      margin: 0;
      max-width: 46ch;
      color: var(--fd-ink-2);
      font-size: clamp(0.95rem, 1.5vw, 1.05rem);
      line-height: 1.6;
    }
    .nf-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-xs);
      margin-top: var(--space-sm);
    }
    .nf-clouds {
      position: absolute;
      inset-inline: 0;
      bottom: -1px;
      width: 100%;
      height: clamp(52px, 8vw, 88px);
      pointer-events: none;
      z-index: 1;
    }
    @keyframes nf-float {
      0%,
      100% {
        transform: translateY(0);
      }
      50% {
        transform: translateY(-6px);
      }
    }
    @keyframes nf-steam-rise {
      0%,
      100% {
        opacity: 0.45;
        transform: translateY(0);
      }
      50% {
        opacity: 0.85;
        transform: translateY(-4px);
      }
    }
    @media (max-width: 48rem) {
      .nf-motif {
        display: none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .nf-illustration,
      .nf-steam path {
        animation: none;
      }
    }
  `,
})
export class NotFoundPage {
  readonly heading = 'Không tìm thấy trang';
  constructor() {
    inject(PageMeta).set({
      title: 'Không tìm thấy trang',
      description: 'Đường dẫn có thể đã sai hoặc trang đã được chuyển.',
      path: '/khong-co',
      robots: 'noindex,nofollow',
    });
  }
}
