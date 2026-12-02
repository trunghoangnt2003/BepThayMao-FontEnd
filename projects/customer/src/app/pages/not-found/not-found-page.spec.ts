import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotFoundPage } from './not-found-page';

describe('Customer not-found page', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideLocationMocks()] });
  });

  it('names the problem, echoes the requested path and offers four ways on', async () => {
    TestBed.inject(Location).go('/xoi-ga-dac-biet?ref=zalo');
    const fixture = TestBed.createComponent(NotFoundPage);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;

    expect(html.querySelector('h1')?.textContent.trim()).toBe('Không tìm thấy trang');
    const chip = html.querySelector('.nf-path')?.textContent ?? '';
    expect(chip).toContain('/xoi-ga-dac-biet');
    expect(chip).not.toContain('ref=zalo');
    const links = [...html.querySelectorAll<HTMLAnchorElement>('.nf-ways a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/dat-mon',
      '/co-so',
      '/tra-don',
      '/',
    ]);
    expect(links[0].textContent).toContain('Đặt món');
    expect(document.title).toContain('Không tìm thấy trang');
  });

  it('hides the path chip when the path is empty', async () => {
    const fixture = TestBed.createComponent(NotFoundPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.nf-path')).toBeNull();
  });
});
