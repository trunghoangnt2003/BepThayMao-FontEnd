import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  BannerDto,
  BannerInputRequest,
  BranchDishDto,
  BranchResponse,
  BulkAvailabilityRequest,
  BulkAvailabilityResult,
  CancelReasonCode,
  CategoryInputRequest,
  ChangeOrderStatusRequest,
  DishDto,
  DishInputRequest,
  LegalInputRequest,
  ListManagerDishesPageParams,
  ListOwnerBannersPageParams,
  ListOwnerCategoriesPageParams,
  ListOwnerDishesPageParams,
  ListOwnerOrdersPageParams,
  PagedResultOfBannerDto,
  PagedResultOfBranchDishDto,
  PagedResultOfDishDto,
  PagedResultOfMenuCategoryDto,
  PagedResultOfOrderDto,
  MenuCategoryDto,
  NotificationDto,
  OrderDto,
  OrderStatus,
  PaymentStatus,
  PaymentView,
  ReceiptCopy,
  OwnerLegalDto,
  PolicyDto,
  PolicyKind,
  ShopContentDto,
} from '@bepthaymao/api-client';
import { ManagerService, OwnerService, ShopService } from '@bepthaymao/api-client/endpoints';
import { AccessTokenStore } from '@bepthaymao/core';
import {
  catchError,
  EMPTY,
  expand,
  map,
  Observable,
  of,
  reduce,
  switchMap,
  throwError,
} from 'rxjs';

/** Ảnh đã nằm ở kho tạm: key để gửi khi lưu, link xem trước có hạn. */
export interface UploadedImage {
  readonly uploadKey: string;
  readonly previewUrl: string;
}

/**
 * Lời gọi API cho Vận hành và Quản trị. Owner là superadmin trên cơ sở của mình (FR-003a): dùng /owner/*,
 * Quản lý dùng /manager/* (không nhận branchId).
 */
@Injectable({ providedIn: 'root' })
export class ShopAdminService {
  private readonly owner = inject(OwnerService);
  private readonly manager = inject(ManagerService);
  private readonly store = inject(AccessTokenStore);
  private readonly shop = inject(ShopService);
  private readonly http = inject(HttpClient);

  isOwner(): boolean {
    return this.store.session()?.role === 'Owner';
  }

  branches(): Observable<BranchResponse[]> {
    return this.isOwner() ? this.owner.listOwnerBranches() : of([]);
  }

  orders(
    branchId: string | null,
    status: OrderStatus | null,
    paymentStatus: PaymentStatus | null = null,
  ): Observable<OrderDto[]> {
    // Tham số query bỏ qua khi không lọc (client sinh tự động nhận undefined, không nhận null).
    const filters = { ...(paymentStatus ? { paymentStatus } : {}), ...(status ? { status } : {}) };
    return this.isOwner()
      ? this.owner.listOwnerOrders({ ...filters, ...(branchId ? { branchId } : {}) })
      : this.manager.listManagerOrders(filters);
  }

  ordersPage(params: ListOwnerOrdersPageParams): Observable<PagedResultOfOrderDto> {
    // Quản lý: server khoá vào cơ sở của mình và bỏ qua branchId.
    return this.isOwner()
      ? this.owner.listOwnerOrdersPage(params)
      : this.manager.listManagerOrdersPage(params);
  }

  kitchenOrders(branchId: string | null, status: 'Accepted' | 'Preparing'): Observable<OrderDto[]> {
    const pageSize = 100;
    const read = (page: number) =>
      this.ordersPage({ branchId: branchId ?? undefined, status, pageSize, page });
    return read(1).pipe(
      expand((result) =>
        result.items.length > 0 && result.page * result.pageSize < result.totalCount
          ? read(result.page + 1)
          : EMPTY,
      ),
      reduce((orders, page) => [...orders, ...page.items], [] as OrderDto[]),
    );
  }

  ordersExport(params: ListOwnerOrdersPageParams): Observable<Blob> {
    return this.isOwner()
      ? this.owner.listOwnerOrdersExport(params)
      : this.manager.listManagerOrdersExport(params);
  }

  /** Tồn kho một trang: Owner chọn cơ sở (bắt buộc), Quản lý luôn là cơ sở của mình. */
  stockPage(
    branchId: string | null,
    params: ListManagerDishesPageParams,
  ): Observable<PagedResultOfBranchDishDto> {
    if (!this.isOwner()) return this.manager.listManagerDishesPage(params);
    return branchId
      ? this.owner.listOwnerBranchDishesPage(branchId, params)
      : of({ items: [], page: 1, pageSize: params.pageSize ?? 20, totalCount: 0 });
  }

  stockExport(branchId: string | null, params: ListManagerDishesPageParams): Observable<Blob> {
    if (!this.isOwner()) return this.manager.listManagerDishesExport(params);
    return branchId ? this.owner.listOwnerBranchDishesExport(branchId, params) : of(new Blob());
  }

  confirmPayment(orderId: string, note: string): Observable<OrderDto> {
    return this.owner.confirmOrderPayment(orderId, { note: note || null });
  }

  receiptLookup(orderId: string): Observable<string | null> {
    const response = this.isOwner()
      ? this.owner.getOwnerReceiptLookup(orderId)
      : this.manager.getManagerReceiptLookup(orderId);
    return response.pipe(map((result) => result.imageUrl));
  }

  queueReceipt(orderId: string, copy: ReceiptCopy): Observable<void> {
    return this.isOwner()
      ? this.owner.queueOwnerReceipt(orderId, { copy })
      : this.manager.queueManagerReceipt(orderId, { copy });
  }

  setInternalNote(orderId: string, internalNote: string | null): Observable<OrderDto> {
    const body = { internalNote };
    return this.isOwner()
      ? this.owner.setOwnerOrderInternalNote(orderId, body)
      : this.manager.setManagerOrderInternalNote(orderId, body);
  }

  changeOrderStatus(orderId: string, request: ChangeOrderStatusRequest): Observable<OrderDto> {
    return this.isOwner()
      ? this.owner.changeOwnerOrderStatus(orderId, request)
      : this.manager.changeOrderStatus(orderId, request);
  }

  notifications(branchId: string | null = null, page = 1): Observable<NotificationDto[]> {
    return this.isOwner()
      ? this.owner.listOwnerNotifications({ ...(branchId ? { branchId } : {}), page })
      : this.manager.listManagerNotifications({ page });
  }

  payments(page = 1): Observable<PaymentView[]> {
    return this.isOwner()
      ? this.owner.listOwnerPayments({ page })
      : this.manager.listManagerPayments({ page });
  }

  setBulkAvailability(
    branchId: string | null,
    body: BulkAvailabilityRequest,
  ): Observable<BulkAvailabilityResult> {
    if (!this.isOwner()) return this.manager.setManagerDishesAvailability(body);
    if (!branchId) return throwError(() => new Error('Chưa chọn cơ sở.'));
    return this.owner.setOwnerDishesAvailability(branchId, body);
  }

  setAvailability(
    branchId: string,
    dishId: string,
    isAvailable: boolean,
  ): Observable<BranchDishDto> {
    return this.isOwner()
      ? this.owner.setOwnerDishAvailability(branchId, dishId, { isAvailable })
      : this.manager.setManagerDishAvailability(dishId, { isAvailable });
  }

  dishes(): Observable<DishDto[]> {
    return this.owner.listOwnerDishes();
  }

  saveDish(id: string | null, input: DishInputRequest): Observable<DishDto> {
    return id ? this.owner.updateOwnerDish(id, input) : this.owner.createOwnerDish(input);
  }

  stockCategories(): Observable<Pick<MenuCategoryDto, 'id' | 'name'>[]> {
    if (this.isOwner()) return this.categories();
    return this.manager.listManagerDishes().pipe(
      map((dishes) => {
        const categories = new Map<string, Pick<MenuCategoryDto, 'id' | 'name'>>();
        for (const dish of dishes) {
          if (dish.categoryInfo) categories.set(dish.categoryInfo.id, dish.categoryInfo);
        }
        return [...categories.values()];
      }),
    );
  }

  categories(): Observable<MenuCategoryDto[]> {
    return this.owner.listOwnerCategories();
  }

  categoriesPage(params: ListOwnerCategoriesPageParams): Observable<PagedResultOfMenuCategoryDto> {
    return this.owner.listOwnerCategoriesPage(params);
  }

  categoriesExport(params: ListOwnerCategoriesPageParams): Observable<Blob> {
    return this.owner.listOwnerCategoriesExport(params);
  }

  dishesPage(params: ListOwnerDishesPageParams): Observable<PagedResultOfDishDto> {
    return this.owner.listOwnerDishesPage(params);
  }

  dishesExport(params: ListOwnerDishesPageParams): Observable<Blob> {
    return this.owner.listOwnerDishesExport(params);
  }

  saveCategory(id: string | null, input: CategoryInputRequest): Observable<MenuCategoryDto> {
    return id ? this.owner.updateOwnerCategory(id, input) : this.owner.createOwnerCategory(input);
  }

  reorderCategories(orderedIds: string[]): Observable<void> {
    return this.owner.reorderOwnerCategories({ orderedIds });
  }

  reorderDishes(orderedIds: string[]): Observable<void> {
    return this.owner.reorderOwnerDishes({ orderedIds });
  }

  deleteCategory(id: string): Observable<void> {
    return this.owner.deleteOwnerCategory(id);
  }

  deleteDish(id: string): Observable<void> {
    return this.owner.deleteOwnerDish(id);
  }

  /**
   * Tải ảnh lên kho tạm MinIO bằng presigned POST (ADR-0022): không qua api, không gắn token đăng nhập.
   * Ảnh chỉ thành công khai khi lưu món/banner với `imageUploadKey`; `previewUrl` là presigned GET hết hạn sau 10 phút.
   */
  uploadImage(file: File): Observable<UploadedImage> {
    return this.owner.presignMediaUpload({ contentType: file.type }).pipe(
      switchMap((presign) => {
        const form = new FormData();
        for (const [name, value] of Object.entries(presign.fields)) form.append(name, value);
        form.append('file', file);
        return this.http.post(presign.uploadUrl, form, { responseType: 'text' }).pipe(
          // MinIO từ chối theo policy (sai loại, quá cỡ, hết hạn): báo như ảnh không hợp lệ, không phải lỗi đăng nhập.
          catchError(() => throwError(() => new HttpErrorResponse({ status: 400 }))),
          map(() => ({ uploadKey: presign.uploadKey, previewUrl: presign.previewUrl })),
        );
      }),
    );
  }

  banners(): Observable<BannerDto[]> {
    return this.owner.listOwnerBanners();
  }

  bannersPage(params: ListOwnerBannersPageParams): Observable<PagedResultOfBannerDto> {
    return this.owner.listOwnerBannersPage(params);
  }

  bannersExport(params: ListOwnerBannersPageParams): Observable<Blob> {
    return this.owner.listOwnerBannersExport(params);
  }

  saveBanner(id: string | null, input: BannerInputRequest): Observable<BannerDto> {
    return id ? this.owner.updateOwnerBanner(id, input) : this.owner.createOwnerBanner(input);
  }

  deleteBanner(id: string): Observable<void> {
    return this.owner.deleteOwnerBanner(id);
  }

  content(): Observable<ShopContentDto> {
    return this.shop.getShopContent();
  }

  saveAbout(about: string): Observable<ShopContentDto> {
    return this.owner.updateOwnerAbout({ about });
  }

  legal(): Observable<OwnerLegalDto> {
    return this.owner.getOwnerLegal();
  }

  saveLegal(input: LegalInputRequest): Observable<OwnerLegalDto> {
    return this.owner.updateOwnerLegal(input);
  }

  savePolicy(kind: PolicyKind, body: string): Observable<PolicyDto> {
    return this.owner.updateOwnerPolicy(kind, { body });
  }
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PendingPayment: 'Chờ thanh toán',
  Paid: 'Đã thanh toán, chờ nhận',
  Accepted: 'Đã nhận đơn',
  Preparing: 'Đang chuẩn bị',
  Delivering: 'Đang giao',
  Completed: 'Đã hoàn thành',
  Cancelled: 'Đã hủy',
};

export const CANCEL_REASON_LABELS: Record<Exclude<CancelReasonCode, null>, string> = {
  OutOfStock: 'Hết món',
  CustomerRequested: 'Khách yêu cầu hủy',
  CustomerUnreachable: 'Không liên hệ được khách',
  OutOfDeliveryArea: 'Ngoài phạm vi giao hàng',
  Other: 'Lý do khác',
};

export const CATEGORY_LABELS = { XoiMan: 'Xôi mặn', XoiNgot: 'Xôi ngọt', Chay: 'Chay' } as const;

export function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)}\u00a0đ`;
}

export function formatTime(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}
