import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { DeliveryMapController, DeliveryPoint } from './delivery-map-runtime';

/** Progressive enhancement: khối bản đồ chỉ tải trong browser sau thao tác mở. */
@Component({
  selector: 'cus-delivery-map',
  template: `
    <button class="btn" type="button" [disabled]="opened()" (click)="open()">
      Mở bản đồ để ghim vị trí
    </button>
    <!-- Hướng dẫn và tọa độ chỉ dành cho trình đọc màn hình; giao diện không hiện. -->
    <p class="visually-hidden">
      Có thể ghim bằng chuột, kéo ghim, hoặc dùng bàn phím di chuyển bản đồ rồi chọn vị trí giữa bản
      đồ.
    </p>
    <div #map class="map" [hidden]="!opened()"></div>
    @if (ready()) {
      <button class="btn" type="button" (click)="pickCenter()">Chọn vị trí giữa bản đồ</button>
    }
    @if (failed()) {
      <p role="status">Không tải được bản đồ. Bạn vẫn nhập địa chỉ và chọn cơ sở bên dưới được.</p>
    }
    @if (position(); as point) {
      <p class="visually-hidden" role="status">
        Đã ghim: {{ point.lat.toFixed(5) }}, {{ point.lng.toFixed(5) }}.
      </p>
    }
  `,
  styleUrl: './delivery-map.css',
})
export class DeliveryMap {
  readonly position = input<DeliveryPoint | null>(null);
  readonly picked = output<DeliveryPoint>();
  protected readonly opened = signal(false);
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private controller: DeliveryMapController | null = null;

  constructor() {
    effect(() => {
      const point = this.position();
      if (point) this.controller?.locate(point);
    });
    this.destroyRef.onDestroy(() => {
      this.controller?.destroy();
    });
  }

  protected open(): void {
    if (this.opened()) return;
    this.opened.set(true);
    afterNextRender(
      () => {
        void this.mount();
      },
      { injector: this.injector },
    );
  }

  private async mount(): Promise<void> {
    try {
      const { createDeliveryMap, loadMapStyles } = await import('./delivery-map-runtime');
      await loadMapStyles();
      if (this.destroyRef.destroyed) return;
      this.controller = createDeliveryMap(
        this.container().nativeElement,
        this.position(),
        (point) => {
          this.picked.emit(point);
        },
        () => {
          this.failed.set(true);
        },
      );
      this.ready.set(true);
    } catch {
      this.failed.set(true);
    }
  }

  protected pickCenter(): void {
    const point = this.controller?.center();
    if (point) this.picked.emit(point);
  }
}
