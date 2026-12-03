import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DishDto, MenuCategoryDto } from '@bepthaymao/api-client';
import { of, Subject, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { DishesPage } from './dishes-page';
import { choose, optionLabels, selectHost } from '../../../shared/testing/select';

function paged(items: DishDto[]) {
  return of({ items, page: 1, pageSize: 20, totalCount: items.length });
}

const categories: MenuCategoryDto[] = [
  { id: 'cat-man', name: 'Xôi mặn', isAddon: false, sortOrder: 1, isActive: true },
  { id: 'cat-ngot', name: 'Xôi ngọt', isAddon: false, sortOrder: 2, isActive: true },
  { id: 'cat-kem', name: 'Đồ ăn kèm', isAddon: true, sortOrder: 3, isActive: true },
];

const dish: DishDto = {
  id: 'd-1',
  name: 'Xôi gà',
  description: null,
  price: 40000,
  imageUrl: '/images/mon/cu.jpg',
  category: 'XoiMan',
  isFeatured: false,
  sortOrder: 1,
  orderCount: 0,
  unavailableBranchCount: 0,
  categoryInfo: categories[0],
};

const uploadImage = vi.fn<ShopAdminService['uploadImage']>();
const saveDish = vi.fn<ShopAdminService['saveDish']>();

beforeEach(() => {
  uploadImage.mockReset();
  saveDish.mockReset();
  saveDish.mockImplementation((_id, input) => of({ ...dish, ...input }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ShopAdminService,
        useValue: {
          dishesPage: vi.fn(() => paged([dish])),
          dishesExport: () => of(new Blob()),
          categories: () => of(categories),
          uploadImage,
          saveDish,
          deleteDish: vi.fn(),
          reorderDishes: vi.fn(() => of(undefined)),
        },
      },
      { provide: ConfirmDialog, useValue: { confirm: vi.fn() } },
    ],
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

async function mountEditing(): Promise<{
  fixture: ComponentFixture<DishesPage>;
  root: HTMLElement;
}> {
  const fixture = TestBed.createComponent(DishesPage);
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  await fixture.whenStable();
  root.querySelector<HTMLButtonElement>('button.rowlink')?.click();
  await fixture.whenStable();
  return { fixture, root };
}

function pick(root: HTMLElement, file: File): void {
  const input = root.querySelector<HTMLInputElement>('#d-img-file');
  if (!input) throw new Error('Thiếu ô chọn ảnh #d-img-file');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
}

function image(name = 'xoi.jpg', type = 'image/jpeg'): File {
  return new File([new Uint8Array([1, 2, 3])], name, { type });
}

function submit(root: HTMLElement): void {
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
}

const fresh = {
  uploadKey: 'k1',
  previewUrl: 'http://localhost:9000/staging/o/k1?X-Amz-Signature=s',
};

function preview(root: HTMLElement): string | null {
  return root.querySelector('.image-preview img')?.getAttribute('src') ?? null;
}

describe('DishesPage image upload', () => {
  it('uploads the picked file once and previews it from MinIO without saving the dish', async () => {
    uploadImage.mockReturnValue(of(fresh));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    expect(uploadImage).toHaveBeenCalledTimes(1);
    expect(preview(root)).toBe(fresh.previewUrl);
    expect(root.querySelector('#d-img')).toBeNull();
    expect(saveDish).not.toHaveBeenCalled();
  });

  it('attaches the uploaded image only when the owner presses save, by upload key', async () => {
    uploadImage.mockReturnValue(of(fresh));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    submit(root);
    await fixture.whenStable();
    expect(saveDish).toHaveBeenCalledTimes(1);
    expect(saveDish.mock.calls[0][0]).toBe('d-1');
    expect(saveDish.mock.calls[0][1]).toMatchObject({ imageUploadKey: 'k1' });
  });

  it('keeps the old image when the panel is closed without saving', async () => {
    uploadImage.mockReturnValue(of(fresh));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('.hlm-sheet__header button')?.click();
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('button.rowlink')?.click();
    await fixture.whenStable();
    expect(saveDish).not.toHaveBeenCalled();
    expect(preview(root)).toBe('/images/mon/cu.jpg');
  });

  it('saves without changing the image when none was picked', async () => {
    const { fixture, root } = await mountEditing();
    submit(root);
    await fixture.whenStable();
    expect(saveDish.mock.calls[0][1]).toMatchObject({
      imageUrl: '/images/mon/cu.jpg',
      imageUploadKey: null,
    });
  });
});

function text(root: HTMLElement, selector: string): string {
  return root.querySelector(selector)?.textContent.trim() ?? '';
}

describe('DishesPage featured switch', () => {
  it('sends only writable fields and toggles both ways without losing image or addons', async () => {
    const { fixture, root } = await mountEditing();
    root.querySelector<HTMLButtonElement>('.hlm-sheet__header button')?.click();
    await fixture.whenStable();
    const toggle = root.querySelector<HTMLButtonElement>('button[role="switch"]');
    if (!toggle) throw new Error('Missing featured switch');
    toggle.click();
    await fixture.whenStable();
    expect(saveDish).toHaveBeenLastCalledWith(dish.id, {
      name: dish.name,
      description: dish.description,
      price: dish.price,
      category: dish.category,
      categoryId: categories[0].id,
      imageUrl: dish.imageUrl,
      imageUploadKey: null,
      isFeatured: true,
      sortOrder: dish.sortOrder,
      addonIds: null,
    });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('blocks duplicate saves and shows a visible failure while keeping the current value', async () => {
    const pending = new Subject<DishDto>();
    saveDish.mockReturnValue(pending);
    const { fixture, root } = await mountEditing();
    root.querySelector<HTMLButtonElement>('.hlm-sheet__header button')?.click();
    await fixture.whenStable();
    const toggle = root.querySelector<HTMLButtonElement>('button[role="switch"]');
    if (!toggle) throw new Error('Missing featured switch');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.disabled).toBe(true);
    toggle.click();
    expect(saveDish).toHaveBeenCalledTimes(1);
    pending.error(new HttpErrorResponse({ status: 400 }));
    await fixture.whenStable();
    expect(toggle.disabled).toBe(false);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Không đổi được');
    expect(root.querySelector('[role="alert"]')?.classList.contains('visually-hidden')).toBe(false);
  });
});

describe('DishesPage image checks and states', () => {
  it('blocks a file of the wrong type in the browser and announces why', async () => {
    const { fixture, root } = await mountEditing();
    pick(root, image('xoi.gif', 'image/gif'));
    await fixture.whenStable();
    expect(uploadImage).not.toHaveBeenCalled();
    expect(text(root, '[role="alert"]')).toBe('Chỉ nhận ảnh JPEG, PNG hoặc WebP.');
    const input = root.querySelector('#d-img-file');
    expect(input?.getAttribute('aria-describedby')).toContain('d-img-error');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(preview(root)).toBe('/images/mon/cu.jpg');
  });

  it('blocks a file over 2 MiB without sending it', async () => {
    const { fixture, root } = await mountEditing();
    const big = new File([new Uint8Array(2_097_153)], 'lon.jpg', { type: 'image/jpeg' });
    pick(root, big);
    await fixture.whenStable();
    expect(uploadImage).not.toHaveBeenCalled();
    expect(text(root, '[role="alert"]')).toBe('Ảnh lớn hơn 2 MB. Chọn ảnh nhỏ hơn.');
  });

  it('shows a polite uploading status and locks save and the picker until it ends', async () => {
    const pending = new Subject<typeof fresh>();
    uploadImage.mockReturnValue(pending);
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    expect(text(root, '.image-status[aria-live="polite"]')).toContain('Đang tải ảnh…');
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    expect(root.querySelector<HTMLInputElement>('#d-img-file')?.disabled).toBe(true);
    pending.next(fresh);
    pending.complete();
    await fixture.whenStable();
    expect(text(root, '.image-status')).toContain('Đã tải ảnh lên');
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
    expect(document.activeElement?.id).toBe('d-img-file');
  });
});

describe('DishesPage image failures and removal', () => {
  it('shows the fixed Vietnamese sentence for a rejected image and keeps the current one', async () => {
    uploadImage.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    expect(text(root, '[role="alert"]')).toBe('Ảnh không đọc được. Thử ảnh khác.');
    expect(preview(root)).toBe('/images/mon/cu.jpg');
    expect(document.activeElement?.id).toBe('d-img-file');
  });

  it('adds the correlation id on a server failure, then clears it on the next good upload', async () => {
    uploadImage.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503, error: { correlationId: 'abc-123' } })),
    );
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    expect(text(root, '[role="alert"]')).toContain('Mã lỗi: abc-123');
    uploadImage.mockReturnValueOnce(of(fresh));
    pick(root, image());
    await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('#d-img-file')?.getAttribute('aria-invalid')).toBeNull();
  });

  it('removes the image with "Bỏ ảnh", returns focus to the picker and saves without it', async () => {
    const { fixture, root } = await mountEditing();
    const remove = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent.trim() === 'Bỏ ảnh',
    );
    if (!remove) throw new Error('Thiếu nút Bỏ ảnh');
    remove.click();
    await fixture.whenStable();
    expect(root.querySelector('.image-preview')).toBeNull();
    expect(document.activeElement?.id).toBe('d-img-file');
    submit(root);
    await fixture.whenStable();
    expect(saveDish.mock.calls[0][1]).toMatchObject({ imageUrl: null, imageUploadKey: null });
  });
});

describe('DishesPage category tabs', () => {
  it('filters by category on the server and shows the shared no-results state', async () => {
    const service = TestBed.inject(ShopAdminService) as unknown as {
      dishesPage: ReturnType<typeof vi.fn>;
    };
    const fixture = TestBed.createComponent(DishesPage);
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(root.querySelectorAll('button.rowlink')).toHaveLength(1);

    service.dishesPage.mockReturnValueOnce(paged([]));
    const filter = [...root.querySelectorAll('.list-filter')].find((l) =>
      l.textContent.includes('Nhóm món'),
    );
    await choose(selectHost(filter), 'Xôi ngọt', () => fixture.whenStable());
    expect(service.dishesPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: 'cat-ngot', page: 1 }),
    );
    expect(root.textContent).toContain('Không tìm thấy kết quả');
  });
});

describe('DishesPage dynamic categories', () => {
  it('lists the owner categories as a filter and as picker options', async () => {
    const { root } = await mountEditing();
    const filter = [...root.querySelectorAll('.list-filter')].find((l) =>
      l.textContent.includes('Nhóm món'),
    );
    expect(optionLabels(selectHost(filter))).toEqual([
      'Tất cả',
      'Xôi mặn',
      'Xôi ngọt',
      'Đồ ăn kèm',
    ]);
    expect(optionLabels(selectHost(root.querySelector('#d-cat')))).toEqual([
      'Xôi mặn',
      'Xôi ngọt',
      'Đồ ăn kèm',
    ]);
  });

  it('saves the picked category id and keeps the legacy group of the dish', async () => {
    const { fixture, root } = await mountEditing();
    await choose(selectHost(root.querySelector('#d-cat')), 'Đồ ăn kèm', () => fixture.whenStable());
    submit(root);
    expect(saveDish.mock.calls[0][1]).toMatchObject({ categoryId: 'cat-kem', category: 'XoiMan' });
  });
});

describe('DishesPage empty menu', () => {
  it('offers the one action that fills an empty menu', async () => {
    TestBed.overrideProvider(ShopAdminService, {
      useValue: {
        dishesPage: () => paged([]),
        dishesExport: () => of(new Blob()),
        categories: () => of(categories),
        uploadImage,
        saveDish,
        deleteDish: vi.fn(),
      },
    });
    const fixture = TestBed.createComponent(DishesPage);
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    await fixture.whenStable();
    const empty = root.querySelector('btm-list-empty');
    expect(empty?.querySelector('h2')?.textContent.trim()).toBe('Chưa có món nào');
    empty?.querySelector<HTMLButtonElement>('button')?.click();
    await fixture.whenStable();
    expect(document.body.textContent).toContain('Giá và ảnh áp dụng cho mọi cơ sở.');
  });
});

describe('DishesPage view mode', () => {
  it('switches between table and grid view', async () => {
    const fixture = TestBed.createComponent(DishesPage);
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const gridBtn = [...root.querySelectorAll<HTMLButtonElement>('button[hlmToggleItem]')].find(
      (b) => b.textContent.trim() === 'Thẻ lưới',
    );
    gridBtn?.click();
    await fixture.whenStable();
    expect(root.querySelector('.dish-grid')).not.toBeNull();
    const tableBtn = [...root.querySelectorAll<HTMLButtonElement>('button[hlmToggleItem]')].find(
      (b) => b.textContent.trim() === 'Bảng',
    );
    tableBtn?.click();
    await fixture.whenStable();
    expect(root.querySelector('table')).not.toBeNull();
  });

  it('toggles custom addons in dish form when addon dishes exist', async () => {
    const addonDish: DishDto = {
      ...dish,
      id: 'd-addon',
      name: 'Chả lụa',
      categoryInfo: categories[2],
    };
    const svc = TestBed.inject(ShopAdminService) as unknown as {
      dishesPage: ReturnType<typeof vi.fn>;
    };
    svc.dishesPage.mockReturnValue(paged([dish, addonDish]));
    const fixture = TestBed.createComponent(DishesPage);
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('button.rowlink')?.click();
    await fixture.whenStable();
    const customRadio = root.querySelectorAll<HTMLInputElement>('input[name="dish-addon-mode"]')[1];
    customRadio.click();
    await fixture.whenStable();
    const checkbox = root.querySelector<HTMLInputElement>(
      'fieldset.perm-group input[type="checkbox"]',
    );
    checkbox?.click();
    await fixture.whenStable();
    root.querySelector('form#dish-form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(saveDish).toHaveBeenCalled();
  });
});

describe('DishesPage reorder', () => {
  it('reorders dishes via move down button', async () => {
    const second: DishDto = { ...dish, id: 'd-2', name: 'Xôi xéo', sortOrder: 2 };
    const svc = TestBed.inject(ShopAdminService) as unknown as {
      dishesPage: ReturnType<typeof vi.fn>;
      reorderDishes: ReturnType<typeof vi.fn>;
    };
    svc.dishesPage.mockReturnValue(paged([dish, second]));
    const fixture = TestBed.createComponent(DishesPage);
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('button[aria-label="Thao tác cho món Xôi gà"]')?.click();
    await fixture.whenStable();
    const downBtn = [...document.querySelectorAll<HTMLButtonElement>('button.hlm-menu__item')].find(
      (b) => b.textContent.trim() === 'Chuyển xuống',
    );
    downBtn?.click();
    await fixture.whenStable();
    expect(svc.reorderDishes).toHaveBeenCalled();
  });

  it('updates price inline and handles drag-drop reorder', async () => {
    const second: DishDto = { ...dish, id: 'd-2', name: 'Xôi xéo', sortOrder: 2 };
    const svc = TestBed.inject(ShopAdminService) as unknown as {
      dishesPage: ReturnType<typeof vi.fn>;
      reorderDishes: ReturnType<typeof vi.fn>;
    };
    svc.dishesPage.mockReturnValue(paged([dish, second]));
    const fixture = TestBed.createComponent(DishesPage);
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('button.price-edit')?.click();
    await fixture.whenStable();
    const input = root.querySelector<HTMLInputElement>('.inline-price input');
    if (input) {
      input.value = '45000';
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('.inline-price button[hlmBtn]')?.click();
    await fixture.whenStable();
    expect(saveDish).toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>('button.price-edit')?.click();
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('.inline-price button[variant="ghost"]')?.click();
    await fixture.whenStable();
    const rows = root.querySelectorAll('tbody tr');
    rows[0].dispatchEvent(new Event('dragstart'));
    rows[1].dispatchEvent(new Event('dragover'));
    rows[1].dispatchEvent(new Event('drop'));
    await fixture.whenStable();
    expect(svc.reorderDishes).toHaveBeenCalled();
  });
});
