import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, InjectionToken, PLATFORM_ID } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DEFAULT_IMAGE } from './structured-data';

export const SITE_URL = new InjectionToken<string>('SITE_URL', {
  factory: () => {
    const doc = inject(DOCUMENT);
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    if (browser && doc.location.origin && doc.location.origin !== 'null') {
      return doc.location.origin;
    }
    return 'http://localhost:8080';
  },
});

@Injectable({ providedIn: 'root' })
export class PageMeta {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  /** Gốc site không có dấu / cuối, dùng cho JSON-LD. */
  readonly site = inject(SITE_URL).replace(/\/+$/, '');

  set(value: {
    title: string;
    description: string;
    path: string;
    robots?: string;
    image?: string | null;
    type?: string;
    jsonLd?: Record<string, unknown> | null;
  }): void {
    const title = `Bếp Thầy Mao | ${value.title}`;
    const canonicalUrl = new URL(value.path, this.site).href;
    const imagePath = value.image?.trim() ? value.image : DEFAULT_IMAGE;
    const imageUrl = new URL(imagePath, this.site).href;
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: value.description });
    this.meta.updateTag({ name: 'robots', content: value.robots ?? 'index,follow' });
    for (const [property, content] of Object.entries({
      'og:title': title,
      'og:description': value.description,
      'og:type': value.type ?? 'website',
      'og:url': canonicalUrl,
      'og:image': imageUrl,
      'og:locale': 'vi_VN',
      'og:site_name': 'Bếp Thầy Mao',
    }))
      this.meta.updateTag({ property, content });
    for (const [name, content] of Object.entries({
      'twitter:card': 'summary_large_image',
      'twitter:title': title,
      'twitter:description': value.description,
      'twitter:image': imageUrl,
    }))
      this.meta.updateTag({ name, content });
    const canonical =
      this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]') ??
      this.document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = canonicalUrl;
    this.document.head.appendChild(canonical);
    this.setJsonLd(value.jsonLd ?? null);
  }

  private setJsonLd(data: Record<string, unknown> | null): void {
    const existing = this.document.getElementById('btm-jsonld');
    if (!data) {
      existing?.remove();
      return;
    }
    const script = existing ?? this.document.createElement('script');
    script.id = 'btm-jsonld';
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(data);
    if (!existing) this.document.head.appendChild(script);
  }
}
