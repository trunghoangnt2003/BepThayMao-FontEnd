import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { provideRouteFocus } from './route-focus';

@Component({ template: '<h1 tabindex="-1">{{ title }}</h1><input aria-label="Tìm" />' })
class Page {
  readonly title = 'Trang';
}

@Component({
  imports: [RouterOutlet],
  template: '<main id="main" [attr.aria-label]="label"><router-outlet /></main>',
})
class Shell {
  readonly label = 'Nội dung';
}

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'a', component: Page },
        { path: 'b', component: Page },
      ]),
      provideRouteFocus(),
    ],
  });
  const fixture = TestBed.createComponent(Shell);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  const router = TestBed.inject(Router);
  const go = async (url: string) => {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  };
  await go('/a');
  return { go, root: fixture.nativeElement as HTMLElement };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('provideRouteFocus', () => {
  it('moves focus to the page heading when the page changes', async () => {
    const { go, root } = await setup();
    await go('/b');
    expect(document.activeElement).toBe(root.querySelector('h1'));
  });

  it('keeps focus in the search box when only the query string changes', async () => {
    const { go, root } = await setup();
    const input = root.querySelector('input');
    input?.focus();
    await go('/a?q=xoi');
    await go('/a?q=xoi&page=2');
    expect(document.activeElement).toBe(input);
  });
});
