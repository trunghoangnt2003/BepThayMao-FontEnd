import { TestBed } from '@angular/core/testing';
import { BranchListPage } from './branch-list-page';
import { toTelHref } from '../../ui/tel-href';

describe('Customer branch directory', () => {
  it('renders public data and phone links', async () => {
    const fixture = TestBed.createComponent(BranchListPage);
    fixture.componentRef.setInput('branches', {
      kind: 'loaded',
      branches: [
        {
          id: '1',
          name: 'Cơ sở Mẫu 1',
          address: 'Địa chỉ mẫu',
          phone: '0901234567',
          openTime: '06:00',
          closeTime: '21:30',
        },
      ],
    });
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelectorAll('article')).toHaveLength(1);
    expect(html.querySelector('a')?.href).toBe('tel:+84901234567');
    expect(html.textContent).toContain('06:00 đến 21:30');
    expect(document.title).toBe('Bếp Thầy Mao | Các cơ sở xôi ở Hà Nội: địa chỉ, giờ mở cửa');
    expect(html.querySelector('article')?.id).toBe('1');
  });
  it('renders empty and error states with a normal reload link', async () => {
    const fixture = TestBed.createComponent(BranchListPage);
    fixture.componentRef.setInput('branches', { kind: 'loaded', branches: [] });
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.textContent).toContain('Chưa có cơ sở nào đang hoạt động');
    fixture.componentRef.setInput('branches', {
      kind: 'error',
      error: { kind: 'network', status: 0 },
    });
    await fixture.whenStable();
    expect(html.textContent).toContain('Không tải được danh sách cơ sở');
    expect(html.querySelector('a')?.getAttribute('href')).toBe('/co-so');
  });
  it('normalizes supported Vietnamese telephone formats', () => {
    expect(toTelHref('0280 000 0001')).toBe('tel:+842800000001');
    expect(toTelHref('0901.234.567')).toBe('tel:+84901234567');
    expect(toTelHref('+84901234567')).toBe('tel:+84901234567');
  });
});

describe('Customer branch FAQ', () => {
  it('shows a visible FAQ built from branch data and mirrors it in JSON-LD', async () => {
    const fixture = TestBed.createComponent(BranchListPage);
    fixture.componentRef.setInput('branches', {
      kind: 'loaded',
      branches: [
        {
          id: 'b1',
          name: 'Cầu Giấy',
          address: '12 Trần Duy Hưng',
          phone: '0901234567',
          openTime: '06:00',
          closeTime: '21:30',
        },
      ],
    });
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    const questions = [...html.querySelectorAll('details summary')].map((s) =>
      s.textContent.trim(),
    );
    expect(questions).toContain('Bếp Thầy Mao mở cửa mấy giờ?');
    expect(html.querySelector('.faq')?.textContent).toContain('Cầu Giấy nhận đơn 06:00 đến 21:30.');
    const jsonLd = document.getElementById('btm-jsonld')?.textContent ?? '';
    expect(jsonLd).toContain('"@type":"FAQPage"');
    expect(jsonLd).toContain('"@type":"Restaurant"');
    expect(jsonLd).toContain('"streetAddress":"12 Trần Duy Hưng"');
  });
});
