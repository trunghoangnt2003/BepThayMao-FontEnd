import { Component, input } from '@angular/core';
import { MenuDishDetailDto } from '@bepthaymao/api-client';

/** Khối "Có ở cơ sở" trên trang chi tiết món: mỗi cơ sở một hàng, nhãn trạng thái có chấm màu. */
@Component({
  selector: 'cus-dish-branches',
  template: `
    <section aria-labelledby="branches-h">
      <h2 id="branches-h">Có ở cơ sở</h2>
      <ul>
        @for (branch of branches(); track branch.branchId) {
          <li>
            <span class="name">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 21s-7-6.2-7-12a7 7 0 0114 0c0 5.8-7 12-7 12z" />
                <circle cx="12" cy="9" r="2.5" />
              </svg>
              {{ branch.name }}
            </span>
            <span [class.ok]="branch.isAvailable" class="state">
              {{
                branch.isAvailable
                  ? branch.isOpenNow
                    ? 'Còn món'
                    : 'Còn món, ngoài giờ'
                  : 'Hết món'
              }}
            </span>
          </li>
        }
      </ul>
      <p>Bạn chọn cơ sở ở bước đặt hàng.</p>
    </section>
  `,
  styles: `
    h2 {
      margin-bottom: var(--space-xs);
      color: var(--fd-red);
      font: 700 var(--text-md) / 1.25 var(--font-food-heading);
    }
    ul {
      display: grid;
      gap: var(--space-xs);
      margin-bottom: var(--space-xs);
      padding: 0;
      list-style: none;
    }
    li,
    .name {
      display: flex;
      align-items: center;
      gap: var(--space-xs);
    }
    li {
      justify-content: space-between;
      min-height: 48px;
      padding: 0 14px;
      border-radius: var(--radius-card);
      background: var(--color-paper);
      font-weight: var(--weight-strong);
    }
    svg {
      flex: none;
      width: 18px;
      height: 18px;
      fill: none;
      stroke: var(--color-muted);
      stroke-width: 2;
    }
    .state {
      padding: 2px 10px;
      border-radius: var(--radius-pill);
      background: var(--color-tint);
      color: var(--color-muted);
      font-size: var(--text-sm);
      white-space: nowrap;
    }
    .state.ok {
      background: oklch(94% 0.05 150);
      color: var(--color-success);
    }
    p {
      color: var(--color-ink-2);
      font-size: var(--text-sm);
    }
  `,
})
export class DishBranches {
  readonly branches = input.required<MenuDishDetailDto['branches']>();
}
