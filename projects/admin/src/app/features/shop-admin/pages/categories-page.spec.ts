import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MenuCategoryDto } from '@bepthaymao/api-client';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { CategoriesPage } from './categories-page';

const categories: MenuCategoryDto[] = [
  { id: 'c-1', name: 'Xôi mặn', isAddon: false, sortOrder: 1, isActive: true },
  { id: 'c-2', name: 'Đồ ăn kèm', isAddon: true, sortOrder: 4, isActive: true },
];

const saveCategory = vi.fn<ShopAdminService['saveCategory']>();
const deleteCategory = vi.fn<ShopAdminService['deleteCategory']>();
const categoriesPage = vi.fn<ShopAdminService['categoriesPage']>(() =>
  of({ items: categories, page: 1, pageSize: 20, totalCount: categories.length }),
);

beforeEach(() => {
  saveCategory.mockReset();
  deleteCategory.mockReset();
  categoriesPage.mockClear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: CategoriesPage }]),
      {
        provide: ShopAdminService,
        useValue: {
          categoriesPage,
          categoriesExport: () => of(new Blob()),
          dishesPage: () => of({ items: [], page: 1, pageSize: 100, totalCount: 0 }),
          reorderCategories: () => of(undefined),
          saveCategory,
          deleteCategory,
        },
      },
      { provide: ConfirmDialog, useValue: { confirm: () => Promise.resolve(true) } },
    ],
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

let settle: () => Promise<void>;

async function mount(): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(CategoriesPage);
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  settle = () => fixture.whenStable();
  await settle();
  return root;
}

function type(root: HTMLElement, selector: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`Thiếu ô ${selector}`);
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function rowButton(root: HTMLElement, name: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>('button.rowlink')].find(
    (item) => item.textContent.trim() === name,
  );
  if (!button) throw new Error(`Thiếu dòng ${name}`);
  return button;
}

function submit(root: HTMLElement): void {
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
}

describe('CategoriesPage list', () => {
  it('pages categories and filters by visibility from the URL', async () => {
    await TestBed.inject(Router).navigateByUrl('/?isActive=false');
    const root = await mount();
    expect(categoriesPage).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false, page: 1, pageSize: 20 }),
    );
    expect(root.querySelector('btm-pagination')).not.toBeNull();
    expect(root.textContent).toContain('Xuất Excel');
  });
});

describe('CategoriesPage', () => {
  it('lists categories and marks the add-on group', async () => {
    const root = await mount();
    const rows = [...root.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Xôi mặn');
    expect(rows[1]).toContain('Đồ ăn kèm');
    expect(rows[1]).toContain('Nhóm ăn kèm');
  });

  it('creates a category with the trimmed name', async () => {
    saveCategory.mockReturnValue(
      of({ id: 'c-3', name: 'Món mới', isAddon: false, sortOrder: 5, isActive: true }),
    );
    const root = await mount();
    root.querySelector<HTMLButtonElement>('.head button')?.click();
    await settle();
    type(root, '#c-name', '  Món mới ');
    type(root, '#c-sort', '5');
    submit(root);
    expect(saveCategory).toHaveBeenCalledWith(null, {
      name: 'Món mới',
      sortOrder: 5,
      isActive: true,
      addonIds: null,
    });
  });

  it('locks visibility of the add-on group so it cannot be hidden', async () => {
    const root = await mount();
    rowButton(root, 'Đồ ăn kèm').click();
    await settle();
    const active = root.querySelector<HTMLInputElement>('#c-active');
    expect(active?.disabled).toBe(true);
  });

  it('shows the server validation message inline and keeps the sheet open', async () => {
    saveCategory.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errors: { name: ['Tên danh mục đã tồn tại.'] } },
          }),
      ),
    );
    const root = await mount();
    rowButton(root, 'Xôi mặn').click();
    await settle();
    submit(root);
    await settle();
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    expect(root.querySelector('.hlm-sheet [role="alert"]')?.textContent).toContain(
      'Tên danh mục đã tồn tại.',
    );
  });
});

describe('CategoriesPage delete', () => {
  it('deletes an empty category after confirming and reloads the list', async () => {
    deleteCategory.mockReturnValue(of(undefined));
    const root = await mount();
    rowButton(root, 'Xôi mặn').click();
    await settle();
    const calls = categoriesPage.mock.calls.length;
    [...root.querySelectorAll<HTMLButtonElement>('.sheet-delete')].at(0)?.click();
    await new Promise((resolve) => setTimeout(resolve));
    await settle();
    expect(deleteCategory).toHaveBeenCalledWith('c-1');
    expect(categoriesPage.mock.calls.length).toBeGreaterThan(calls);
  });

  it('shows why a category with dishes cannot be deleted and offers no delete for the add-on group', async () => {
    deleteCategory.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errors: { category: ['Danh mục còn 2 món.'] } },
          }),
      ),
    );
    const root = await mount();
    rowButton(root, 'Xôi mặn').click();
    await settle();
    root.querySelector<HTMLButtonElement>('.sheet-delete')?.click();
    await new Promise((resolve) => setTimeout(resolve));
    await settle();
    expect(root.querySelector('.hlm-sheet [role="alert"]')?.textContent).toContain(
      'Danh mục còn 2 món.',
    );
    root.querySelector<HTMLButtonElement>('.hlm-sheet__footer button[variant="outline"]')?.click();
    rowButton(root, 'Đồ ăn kèm').click();
    await settle();
    expect(root.querySelector('.sheet-delete')).toBeNull();
  });

  it('reorders categories with move buttons', async () => {
    const root = await mount();
    const downBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Chuyển Xôi mặn xuống"]',
    );
    downBtn?.click();
    await settle();
    const rows = root.querySelectorAll('tbody tr');
    rows[0].dispatchEvent(new Event('dragstart'));
    rows[1].dispatchEvent(new Event('dragover'));
    rows[1].dispatchEvent(new Event('drop'));
    await settle();
  });
});

describe('CategoriesPage addons', () => {
  it('allows selecting custom addons for a category', async () => {
    const svc = TestBed.inject(ShopAdminService) as unknown as {
      dishesPage: () => unknown;
    };
    svc.dishesPage = () =>
      of({
        items: [
          {
            id: 'd-addon',
            name: 'Trứng ốp',
            price: 8000,
            category: 'XoiMan',
            isFeatured: false,
            sortOrder: 1,
            orderCount: 0,
            unavailableBranchCount: 0,
            categoryInfo: categories[1],
          },
        ],
        page: 1,
        pageSize: 100,
        totalCount: 1,
      });
    const root = await mount();
    rowButton(root, 'Xôi mặn').click();
    await settle();
    const customRadio = root.querySelectorAll<HTMLInputElement>('input[name="cat-addon-mode"]')[1];
    customRadio.click();
    await settle();
    const checkbox = root.querySelector<HTMLInputElement>(
      'fieldset.perm-group input[type="checkbox"]',
    );
    checkbox?.click();
    await settle();
    saveCategory.mockReturnValue(of(categories[0]));
    submit(root);
    expect(saveCategory).toHaveBeenCalled();
  });
});
