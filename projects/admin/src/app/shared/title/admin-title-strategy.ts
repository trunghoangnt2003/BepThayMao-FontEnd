import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/** Tab title for a page: `Quản trị Bếp Thầy Mão | {page}`. */
export function adminTitle(page: string | undefined): string {
  return page ? `Quản trị Bếp Thầy Mão | ${page}` : 'Quản trị Bếp Thầy Mão';
}

@Injectable({ providedIn: 'root' })
export class AdminTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    this.title.setTitle(adminTitle(page));
  }
}
