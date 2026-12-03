import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BannerDto } from '@bepthaymao/api-client';
import { ToastService } from '@bepthaymao/ui';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { ContentPage } from './content-page';

function paged(items: BannerDto[]) {
  return { items, page: 1, pageSize: 20, totalCount: items.length };
}

describe('ContentPage save feedback', () => {
  async function render(fail: boolean) {
    const service = {
      bannersPage: vi.fn(() => of(paged([]))),
      bannersExport: vi.fn(() => of(new Blob())),
      content: vi.fn(() => of({ about: 'Giới thiệu quán' })),
      dishes: vi.fn(() => of([])),
      saveAbout: vi.fn(() => (fail ? throwError(() => new Error('network')) : of(undefined))),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ShopAdminService, useValue: service },
        { provide: ConfirmDialog, useValue: { confirm: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ContentPage);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    html
      .querySelector('section[aria-labelledby="about-h"] form')
      ?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    return { html, service, toasts: TestBed.inject(ToastService).toasts() };
  }

  it('shows a success toast after saving the about form', async () => {
    const { service, toasts } = await render(false);
    expect(service.saveAbout).toHaveBeenCalledWith('Giới thiệu quán');
    expect(toasts.at(-1)?.message).toBe('Đã lưu đoạn giới thiệu.');
  });

  it('keeps the failure visible inline as an alert without a success toast', async () => {
    const { html, toasts } = await render(true);
    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'Không lưu được đoạn giới thiệu.',
    );
    expect(html.querySelector('[role="alert"]')?.classList.contains('visually-hidden')).toBe(false);
    expect(toasts).toEqual([]);
  });
});

const banner: BannerDto = {
  id: 'a',
  title: 'Banner A',
  body: 'Nội dung',
  imageUrl: null,
  linkDishId: null,
  sortOrder: 0,
  isActive: true,
};
interface BannerActions {
  load(): void;
  open(value: BannerDto | null): void;
  close(): void;
  saveBanner(): void;
  toggle(value: BannerDto): void;
  move(index: number, step: -1 | 1): void;
  remove(value: BannerDto): Promise<void>;
}
async function renderBanners() {
  const service = {
    bannersPage: vi.fn(() => of(paged([banner, { ...banner, id: 'b', sortOrder: 1 }]))),
    bannersExport: vi.fn(() => of(new Blob())),
    content: vi.fn(() => of({ about: '' })),
    dishes: vi.fn(() => of([{ id: 'd1', name: 'Xôi xéo' }])),
    saveBanner: vi.fn(() => of(banner)),
    deleteBanner: vi.fn(() => of(undefined)),
    uploadImage: vi.fn(() => of({ uploadKey: 'k9', previewUrl: 'http://minio/staging/o/k9?sig' })),
  };
  const confirm = { confirm: vi.fn(() => Promise.resolve(true)) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ShopAdminService, useValue: service },
      { provide: ConfirmDialog, useValue: confirm },
    ],
  });
  const fixture = TestBed.createComponent(ContentPage);
  await fixture.whenStable();
  return {
    fixture,
    service,
    confirm,
    actions: fixture.componentInstance as unknown as BannerActions,
    html: fixture.nativeElement as HTMLElement,
    toast: TestBed.inject(ToastService),
  };
}
const bannerFailure = () =>
  throwError(
    () =>
      new HttpErrorResponse({
        status: 400,
        error: { status: 400, errors: { title: ['Nhập tiêu đề banner.'] } },
      }),
  );

describe('ContentPage banner saves', () => {
  it.each([null, banner])('creates or updates the banner (%s)', async (value) => {
    const { actions, service, toast } = await renderBanners();
    actions.open(value);
    actions.saveBanner();
    expect(service.saveBanner).toHaveBeenCalledWith(
      value?.id ?? null,
      expect.objectContaining({ imageUrl: null }),
    );
    expect(toast.toasts().at(-1)?.message).toContain('Đã lưu banner');
  });
  it('does not save a closed editor', async () => {
    const { actions, service } = await renderBanners();
    actions.open(banner);
    actions.close();
    actions.saveBanner();
    expect(service.saveBanner).not.toHaveBeenCalled();
  });
  it('retains rejected fields in the editor', async () => {
    const { actions, service, fixture, html, toast } = await renderBanners();
    actions.open(banner);
    service.saveBanner.mockReturnValueOnce(bannerFailure());
    actions.saveBanner();
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')?.textContent).toContain('Nhập tiêu đề banner.');
    expect(toast.toasts()).toEqual([]);
  });
});

describe('ContentPage banner image', () => {
  it('uploads a banner image to MinIO and saves it by upload key', async () => {
    const { actions, service, fixture, html } = await renderBanners();
    actions.open(banner);
    await fixture.whenStable();
    const input = html.querySelector<HTMLInputElement>('#b-img-file');
    if (!input) throw new Error('Thiếu ô chọn ảnh banner');
    const file = new File([new Uint8Array([1])], 'banner.jpg', { type: 'image/jpeg' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(service.uploadImage).toHaveBeenCalledWith(file);
    expect(html.querySelector('.image-preview img')?.getAttribute('src')).toBe(
      'http://minio/staging/o/k9?sig',
    );
    actions.saveBanner();
    expect(service.saveBanner).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ imageUploadKey: 'k9', imageUrl: null }),
    );
  });

  it('keeps the current banner image when only the title changes', async () => {
    const { actions, service } = await renderBanners();
    actions.open({ ...banner, imageUrl: '/media/banner/cu.webp' });
    actions.saveBanner();
    expect(service.saveBanner).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ imageUrl: '/media/banner/cu.webp', imageUploadKey: null }),
    );
  });
});

describe('ContentPage banner visibility and ordering', () => {
  it.each([true, false])('toggles visibility (active=%s)', async (isActive) => {
    const { actions, service, toast } = await renderBanners();
    actions.toggle({ ...banner, isActive });
    expect(service.saveBanner).toHaveBeenCalledWith(
      banner.id,
      expect.objectContaining({ isActive: !isActive }),
    );
    expect(toast.toasts().at(-1)?.message).toBe(isActive ? 'Đã ẩn banner.' : 'Đã hiện banner.');
  });
  it('swaps adjacent positions and ignores moves outside the list', async () => {
    const { actions, service, toast } = await renderBanners();
    actions.move(0, -1);
    expect(service.saveBanner).not.toHaveBeenCalled();
    actions.move(0, 1);
    expect(service.saveBanner).toHaveBeenCalledTimes(2);
    expect(service.saveBanner).toHaveBeenCalledWith('a', expect.objectContaining({ sortOrder: 1 }));
    expect(service.saveBanner).toHaveBeenCalledWith('b', expect.objectContaining({ sortOrder: 0 }));
    expect(toast.toasts()).toHaveLength(1);
  });
  it('keeps update failures inline', async () => {
    const { actions, service, fixture, html, toast } = await renderBanners();
    service.saveBanner.mockReturnValueOnce(bannerFailure());
    actions.toggle(banner);
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')?.textContent).toContain('Không lưu được banner.');
    expect(toast.toasts()).toEqual([]);
  });
});

describe('ContentPage load and destructive actions', () => {
  it('asks before deleting and toasts only after deletion', async () => {
    const { actions, service, confirm, toast } = await renderBanners();
    confirm.confirm.mockResolvedValueOnce(false);
    await actions.remove(banner);
    expect(service.deleteBanner).not.toHaveBeenCalled();
    await actions.remove(banner);
    expect(service.deleteBanner).toHaveBeenCalledWith(banner.id);
    expect(toast.toasts().at(-1)?.message).toContain('Đã xóa banner');
  });
  it('keeps delete failures inline', async () => {
    const { actions, service, fixture, html, toast } = await renderBanners();
    service.deleteBanner.mockReturnValueOnce(bannerFailure());
    await actions.remove(banner);
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')?.textContent).toContain('Không xóa được banner.');
    expect(toast.toasts()).toEqual([]);
  });
  it('shows a retry after load failure', async () => {
    const { actions, service, fixture, html } = await renderBanners();
    service.bannersPage.mockReturnValueOnce(bannerFailure());
    actions.load();
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')?.textContent).toContain('Không tải được danh sách');
    actions.load();
    await fixture.whenStable();
    expect(html.textContent).toContain(banner.title);
  });
});

const dragRow = (html: HTMLElement, from: number, to: number) => {
  const rows = html.querySelectorAll('tbody tr');
  rows[from].querySelector('.drag-handle')?.dispatchEvent(new Event('dragstart'));
  rows[to].dispatchEvent(new Event('dragover', { cancelable: true }));
  rows[to].dispatchEvent(new Event('drop', { cancelable: true }));
};

describe('ContentPage banner drag and drop', () => {
  it('saves the new order of the dragged rows and ignores drops in place', async () => {
    const { service, toast, html } = await renderBanners();
    dragRow(html, 1, 1);
    expect(service.saveBanner).not.toHaveBeenCalled();
    dragRow(html, 1, 0);
    expect(service.saveBanner).toHaveBeenCalledTimes(2);
    expect(service.saveBanner).toHaveBeenCalledWith('b', expect.objectContaining({ sortOrder: 0 }));
    expect(service.saveBanner).toHaveBeenCalledWith('a', expect.objectContaining({ sortOrder: 1 }));
    expect(toast.toasts().at(-1)?.message).toBe('Đã đổi thứ tự Banner A.');
  });

  it('ignores drops that did not start from a drag handle', async () => {
    const { service, html } = await renderBanners();
    html.querySelector('tbody tr')?.dispatchEvent(new Event('drop', { cancelable: true }));
    expect(service.saveBanner).not.toHaveBeenCalled();
  });

  it('marks the drop target while dragging and clears it on drag end', async () => {
    const { html, fixture } = await renderBanners();
    const rows = html.querySelectorAll('tbody tr');
    const handle = rows[0].querySelector('.drag-handle');
    handle?.dispatchEvent(new Event('dragstart'));
    rows[1].dispatchEvent(new Event('dragover', { cancelable: true }));
    fixture.detectChanges();
    expect(rows[0].classList.contains('dragging')).toBe(true);
    expect(rows[1].classList.contains('drop-after')).toBe(true);
    handle?.dispatchEvent(new Event('dragend'));
    fixture.detectChanges();
    expect(rows[1].classList.contains('drop-after')).toBe(false);
  });

  it('shows an inline error and reloads when saving the order fails', async () => {
    const { service, html, fixture } = await renderBanners();
    service.saveBanner.mockReturnValue(bannerFailure());
    service.bannersPage.mockClear();
    dragRow(html, 0, 1);
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'Không lưu được thứ tự banner. Thử lại.',
    );
    expect(service.bannersPage).toHaveBeenCalled();
  });
});
