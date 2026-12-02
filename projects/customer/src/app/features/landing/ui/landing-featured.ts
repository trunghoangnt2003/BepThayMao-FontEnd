import { Component, input } from '@angular/core';
import { dishPath } from '../../shop/data-access/dish-url';
import { RouterLink } from '@angular/router';
import { MenuDishDto } from '@bepthaymao/api-client';
import { formatVnd } from '../../shop/data-access/shop-data';
import { DishThumb } from '../../shop/ui/shop-ui';

/** Món quán giới thiệu: hàng thẻ cuộn ngang trên nền đỏ mận, mỗi thẻ có giá thật và liên kết chi tiết món. */
@Component({
  selector: 'cus-landing-featured',
  imports: [RouterLink, DishThumb],
  template: `
    <section class="featured" id="mon-noi-bat" aria-labelledby="featured-h">
      <div class="featured__head">
        <h2 id="featured-h" class="sec-h" data-float>Món quán giới thiệu</h2>
        <p class="sec-lead">Món bán chạy của quán.</p>
      </div>
      <div class="featured__wrap">
        <ul class="featured__track">
          @for (dish of dishes(); track dish.id) {
            <li class="fcard">
              <a class="ph" [routerLink]="dishPath(dish)" tabindex="-1" aria-hidden="true">
                <cus-dish-thumb
                  [name]="dish.name"
                  [category]="dish.category"
                  [imageUrl]="dish.imageUrl"
                />
                <span class="stamp">Món tủ</span>
              </a>
              <div class="bd">
                <h3>
                  <a [routerLink]="dishPath(dish)">{{ dish.name }}</a>
                </h3>
                @if (dish.description) {
                  <p>{{ dish.description }}</p>
                }
                <div class="ft">
                  <span class="price num">{{ formatVnd(dish.price) }}</span>
                </div>
              </div>
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styleUrl: './landing-featured.css',
})
export class LandingFeatured {
  protected readonly dishPath = dishPath;
  readonly dishes = input.required<readonly MenuDishDto[]>();
  protected readonly formatVnd = formatVnd;
}
