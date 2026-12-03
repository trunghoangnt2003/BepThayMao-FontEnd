import { TestBed } from '@angular/core/testing';
import { DeliveryMap } from './delivery-map';

const fake = vi.hoisted(() => ({ create: vi.fn(), destroy: vi.fn(), locate: vi.fn() }));
vi.mock('maplibre-gl', () => ({
  addProtocol: vi.fn(),
  NavigationControl: class {
    readonly label = 'navigation';
  },
  Map: class {
    constructor(options: unknown) {
      fake.create(options);
    }
    getCanvas() {
      return document.createElement('canvas');
    }
    getCenter() {
      return { wrap: () => ({ lat: 10.8, lng: 106.7 }) };
    }
    jumpTo(options: unknown) {
      fake.locate(options);
    }
    addControl() {
      return this;
    }
    on() {
      return this;
    }
    remove() {
      fake.destroy();
    }
  },
  Marker: class {
    setLngLat() {
      return this;
    }
    addTo() {
      return this;
    }
    on() {
      return this;
    }
    remove() {
      return this;
    }
  },
}));

beforeEach(() => {
  fake.create.mockReset();
  fake.destroy.mockReset();
  fake.locate.mockReset();
});

it('does not load a map until requested and offers a keyboard alternative to dragging', async () => {
  const fixture = TestBed.createComponent(DeliveryMap);
  const picked = vi.fn();
  fixture.componentInstance.picked.subscribe(picked);
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  expect(fake.create).not.toHaveBeenCalled();
  html.querySelector('button')?.click();
  await fixture.whenStable();
  await vi.waitFor(() => {
    expect(document.querySelector('link[href="/map-assets/maplibre-gl.css"]')).not.toBeNull();
  });
  document
    .querySelector('link[href="/map-assets/maplibre-gl.css"]')
    ?.dispatchEvent(new Event('load'));
  await vi.waitFor(() => {
    expect(fake.create).toHaveBeenCalledOnce();
  });
  await fixture.whenStable();
  html.querySelectorAll('button')[1].click();
  expect(picked).toHaveBeenCalledWith({ lat: 10.8, lng: 106.7 });
  fixture.componentRef.setInput('position', { lat: 11, lng: 107 });
  await fixture.whenStable();
  expect(fake.locate).toHaveBeenCalledWith({ center: [107, 11] });
  fixture.destroy();
  expect(fake.destroy).toHaveBeenCalledOnce();
});

it('keeps the address and branch fallback available when WebGL cannot initialize', async () => {
  fake.create.mockImplementation(() => {
    throw new Error('WebGL unavailable');
  });
  const fixture = TestBed.createComponent(DeliveryMap);
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  html.querySelector('button')?.click();
  await fixture.whenStable();
  await vi.waitFor(() => {
    expect(document.querySelector('link[href="/map-assets/maplibre-gl.css"]')).not.toBeNull();
  });
  document
    .querySelector('link[href="/map-assets/maplibre-gl.css"]')
    ?.dispatchEvent(new Event('load'));
  await vi.waitFor(() => {
    expect(fake.create).toHaveBeenCalledOnce();
  });
  await fixture.whenStable();
  expect(html.textContent).toContain('Bạn vẫn nhập địa chỉ và chọn cơ sở bên dưới được');
});
