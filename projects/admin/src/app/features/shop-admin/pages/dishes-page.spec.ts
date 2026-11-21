import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DishDto } from '@bepthaymao/api-client';
import { Observable, of } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { DishesPage } from './dishes-page';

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
};

const uploadDishImage = vi.fn<(file: File) => Observable<string>>();
const saveDish = vi.fn<ShopAdminService['saveDish']>();

beforeEach(() => {
  uploadDishImage.mockReset();
  saveDish.mockReset();
  saveDish.mockImplementation((_id, input) => of({ ...dish, ...input }));
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ShopAdminService,
        useValue: {
          dishes: () => of([dish]),
          uploadDishImage,
          saveDish,
          deleteDish: vi.fn(),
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

describe('DishesPage image upload', () => {
  it('uploads the picked file once and previews the server imageUrl without saving the dish', async () => {
    uploadDishImage.mockReturnValue(of('/media/mon/abc.webp'));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    expect(uploadDishImage).toHaveBeenCalledTimes(1);
    expect(root.querySelector<HTMLInputElement>('#d-img')?.value).toBe('/media/mon/abc.webp');
    expect(root.querySelector('.image-preview img')?.getAttribute('src')).toBe(
      '/media/mon/abc.webp',
    );
    expect(saveDish).not.toHaveBeenCalled();
  });

  it('attaches the uploaded image to the dish only when the owner presses save', async () => {
    uploadDishImage.mockReturnValue(of('/media/mon/abc.webp'));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    submit(root);
    await fixture.whenStable();
    expect(saveDish).toHaveBeenCalledTimes(1);
    expect(saveDish.mock.calls[0][0]).toBe('d-1');
    expect(saveDish.mock.calls[0][1].imageUrl).toBe('/media/mon/abc.webp');
  });

  it('keeps the old image when the panel is closed without saving', async () => {
    uploadDishImage.mockReturnValue(of('/media/mon/abc.webp'));
    const { fixture, root } = await mountEditing();
    pick(root, image());
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('.detail-head button')?.click();
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('button.rowlink')?.click();
    await fixture.whenStable();
    expect(saveDish).not.toHaveBeenCalled();
    expect(root.querySelector<HTMLInputElement>('#d-img')?.value).toBe('/images/mon/cu.jpg');
  });
});
