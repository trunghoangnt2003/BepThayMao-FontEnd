import { roleHome } from './role-home';

describe('roleHome', () => {
  it('sends each role to a page that is not the login page', () => {
    expect(roleHome('Owner')).toBe('/owner/overview');
    expect(roleHome('BranchManager')).toBe('/manager/overview');
    expect(roleHome('BranchStaff')).toBe('/forbidden');
    expect(roleHome(undefined)).toBe('/login');
  });
});

it('opens a permitted page for staff without reporting access', () => {
  expect(roleHome('BranchStaff', ['stock.read'])).toBe('/manager/stock');
  expect(roleHome('BranchManager', ['orders.read'])).toBe('/manager/orders');
  expect(roleHome('BranchStaff', [])).toBe('/forbidden');
});
