import express from 'express';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const app = express();
app.use(express.json());
const roles = {
  owner: 'Owner',
  'owner-empty': 'Owner',
  quanly1: 'BranchManager',
  khach1: 'Customer',
};
app.post('/api/v1/auth/login', (request, response) => {
  const { identifier, password } = request.body;
  if (identifier === 'rate-limited')
    return response.status(429).json({ title: 'Too many requests', correlationId: 'mock-rate' });
  if (!Object.hasOwn(roles, identifier) || password !== 'mock-password-only')
    return response.status(401).json({ title: 'Unauthorized', correlationId: 'mock-login' });
  const role = roles[identifier];
  response.cookie('refresh_token', identifier, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/api/v1/auth',
  });
  return response.json({
    accessToken: 'mock-access-' + identifier,
    identifier,
    role,
    expiresIn: 900,
  });
});
app.post('/api/v1/auth/refresh', (request, response) => {
  const identifier = /(?:^|;\s*)refresh_token=(owner-empty|owner|quanly1|khach1)(?:;|$)/.exec(
    request.headers.cookie ?? '',
  )?.[1];
  if (!identifier)
    return response.status(401).json({ title: 'Unauthorized', correlationId: 'mock-refresh' });
  const role = roles[identifier];
  return response.json({
    accessToken: 'mock-access-' + identifier,
    identifier,
    role,
    expiresIn: 900,
  });
});
app.post('/api/v1/auth/logout', (_request, response) => {
  response.clearCookie('refresh_token', { path: '/api/v1/auth' });
  response.status(204).end();
});
app.get('/api/v1/branches', (_request, response) =>
  response.json([
    {
      id: '019a5dc0-0001-7000-8000-000000000001',
      name: 'Cơ sở Mẫu 1',
      address: 'Số 1 Đường Mẫu',
      phone: '02800000001',
      openTime: '06:00',
      closeTime: '21:30',
    },
    {
      id: '019a5dc0-0002-7000-8000-000000000002',
      name: 'Cơ sở Mẫu 2',
      address: 'Số 2 Đường Mẫu',
      phone: '02800000002',
      openTime: '07:00',
      closeTime: '21:00',
    },
  ]),
);
const ownerBranches = [
  {
    id: '019a5dc0-0001-7000-8000-000000000001',
    name: 'Cơ sở Mẫu 1',
    address: 'Số 1 Đường Mẫu',
    lat: 10.7769,
    lng: 106.7009,
    phone: '02800000001',
    isActive: true,
    openTime: '06:00',
    closeTime: '21:30',
    abandonedThresholdMinutes: 10,
    zaloRecipientIds: [],
    bankAccountNo: null,
    bankCode: null,
    sepayAccountRef: null,
    managerIdentifier: 'quanly1',
  },
  {
    id: '019a5dc0-0002-7000-8000-000000000002',
    name: 'Cơ sở Mẫu 2',
    address: 'Số 2 Đường Mẫu',
    lat: 10.78,
    lng: 106.7,
    phone: '02800000002',
    isActive: false,
    openTime: '07:00',
    closeTime: '21:00',
    abandonedThresholdMinutes: 10,
    zaloRecipientIds: [],
    bankAccountNo: null,
    bankCode: null,
    sepayAccountRef: null,
    managerIdentifier: 'quanly2',
  },
  {
    id: '019a5dc0-0003-7000-8000-000000000003',
    name: 'Cơ sở Mẫu 3',
    address: 'Số 3 Đường Mẫu',
    lat: 10.79,
    lng: 106.71,
    phone: '02800000003',
    isActive: true,
    openTime: '06:30',
    closeTime: '20:30',
    abandonedThresholdMinutes: 10,
    zaloRecipientIds: [],
    bankAccountNo: null,
    bankCode: null,
    sepayAccountRef: null,
    managerIdentifier: 'quanly3',
  },
];
const ownerTokens = ['Bearer mock-access-owner', 'Bearer mock-access-owner-empty'];
const ownerOnly = (request, response, next) =>
  ownerTokens.includes(request.headers.authorization)
    ? next()
    : response.status(401).json({ title: 'Unauthorized', correlationId: 'mock-owner' });
app.get('/api/v1/owner/branches', ownerOnly, (request, response) =>
  response.json(request.headers.authorization === ownerTokens[1] ? [] : ownerBranches),
);
app.post('/api/v1/owner/branches', ownerOnly, (request, response) => {
  const { branch, manager } = request.body;
  if (manager?.identifier === 'trung-ten')
    return response.status(409).json({
      title: 'Conflict',
      errors: { 'manager.identifier': ['Duplicate identifier.'] },
      correlationId: 'mock-conflict',
    });
  const created = {
    ...branch,
    id: '019a5dc0-' + String(ownerBranches.length + 1).padStart(4, '0') + '-7000-8000-00000000abcd',
    bankAccountNo: branch.bankAccountNo ?? null,
    bankCode: branch.bankCode ?? null,
    sepayAccountRef: branch.sepayAccountRef ?? null,
    managerIdentifier: manager.identifier,
  };
  ownerBranches.push(created);
  return response
    .status(201)
    .location('/api/v1/owner/branches/' + created.id)
    .json(created);
});
app.get('/api/v1/owner/branches/:id', ownerOnly, (request, response) => {
  const found = ownerBranches.find((branch) => branch.id === request.params.id);
  return found
    ? response.json(found)
    : response.status(404).json({ title: 'Not found.', correlationId: 'mock-missing' });
});
const OWNER_KEYS = [
  'name',
  'address',
  'phone',
  'lat',
  'lng',
  'openTime',
  'closeTime',
  'abandonedThresholdMinutes',
  'zaloRecipientIds',
  'isActive',
];
app.put('/api/v1/owner/branches/:id', ownerOnly, (request, response) => {
  const found = ownerBranches.find((branch) => branch.id === request.params.id);
  if (!found)
    return response.status(404).json({ title: 'Not found.', correlationId: 'mock-missing' });
  const body = request.body ?? {};
  if (!OWNER_KEYS.every((key) => Object.hasOwn(body, key)))
    return response.status(400).json({
      title: 'Bad Request',
      errors: { '': ['Thiếu trường bắt buộc.'] },
      correlationId: 'mock-owner-keys',
    });
  if (body.closeTime <= body.openTime)
    return response.status(400).json({
      title: 'Bad Request',
      errors: { closeTime: ['Giờ đóng phải sau giờ mở.'] },
      correlationId: 'mock-owner-time',
    });
  Object.assign(found, {
    ...body,
    bankAccountNo: body.bankAccountNo ?? null,
    bankCode: body.bankCode ?? null,
    sepayAccountRef: body.sepayAccountRef ?? null,
  });
  return response.json(found);
});
app.post('/api/v1/owner/branches/:id/manager/reset-password', ownerOnly, (request, response) => {
  if (!ownerBranches.some((branch) => branch.id === request.params.id))
    return response.status(404).json({ title: 'Not found.', correlationId: 'mock-missing' });
  const { newPassword } = request.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 10)
    return response.status(400).json({
      title: 'Bad Request',
      errors: { newPassword: ['Mật khẩu cần ít nhất 10 ký tự.'] },
      correlationId: 'mock-owner-password',
    });
  return response.status(204).end();
});
// 1x1 lossless WebP, cùng loại với ảnh server trả sau khi mã hóa lại.
const WEBP_1X1 = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const ownerDishes = [
  {
    id: '019a5dc0-00d1-7000-8000-000000000001',
    name: 'Xôi gà mẫu',
    description: null,
    price: 40000,
    imageUrl: '/images/mon/xoi-ga-bat.jpg',
    category: 'XoiMan',
    isFeatured: false,
    sortOrder: 1,
    orderCount: 0,
    unavailableBranchCount: 0,
  },
];
app.get('/media/mon/:name', (_request, response) => response.type('image/webp').send(WEBP_1X1));
app.get('/api/v1/owner/dishes', ownerOnly, (_request, response) => response.json(ownerDishes));
app.post('/api/v1/owner/dishes', ownerOnly, (request, response) => {
  const created = {
    ...request.body,
    id: '019a5dc0-00d2-7000-8000-' + String(ownerDishes.length + 1).padStart(12, '0'),
    orderCount: 0,
    unavailableBranchCount: 0,
  };
  ownerDishes.push(created);
  return response.status(201).json(created);
});
app.put('/api/v1/owner/dishes/:id', ownerOnly, (request, response) => {
  const found = ownerDishes.find((dish) => dish.id === request.params.id);
  if (!found)
    return response.status(404).json({ title: 'Not found.', correlationId: 'mock-missing' });
  Object.assign(found, request.body);
  return response.json(found);
});
app.delete('/api/v1/owner/dishes/:id', ownerOnly, (request, response) => {
  const index = ownerDishes.findIndex((dish) => dish.id === request.params.id);
  if (index >= 0) ownerDishes.splice(index, 1);
  return response.status(204).end();
});
// Mô phỏng POST /owner/dish-images: chỉ kiểm có thân multipart, trả đường dẫn ảnh dạng server sinh.
app.post(
  '/api/v1/owner/dish-images',
  ownerOnly,
  express.raw({ type: () => true, limit: '3mb' }),
  (request, response) =>
    Buffer.isBuffer(request.body) && request.body.length > 0
      ? response
          .status(201)
          .json({ imageUrl: '/media/mon/' + randomBytes(16).toString('hex') + '.webp' })
      : response.status(400).json({ title: 'Bad Request', correlationId: 'mock-image-empty' }),
);
const managerOnly = (request, response, next) =>
  request.headers.authorization === 'Bearer mock-access-quanly1'
    ? next()
    : response.status(401).json({ title: 'Unauthorized', correlationId: 'mock-manager' });
const MANAGER_KEYS = [
  'phone',
  'openTime',
  'closeTime',
  'abandonedThresholdMinutes',
  'zaloRecipientIds',
];
const managerView = (() => {
  const { id, lat, lng, managerIdentifier, ...view } = ownerBranches[0];
  return { ...view, zaloRecipientIds: [...view.zaloRecipientIds] };
})();
app.get('/api/v1/manager/branch/settings', managerOnly, (_request, response) =>
  response.json(managerView),
);
app.put('/api/v1/manager/branch/settings', managerOnly, (request, response) => {
  const body = request.body ?? {};
  const keys = Object.keys(body).sort();
  if (keys.join() !== [...MANAGER_KEYS].sort().join())
    return response.status(400).json({
      title: 'Bad Request',
      errors: {
        '': [
          'Chỉ nhận năm trường: phone, openTime, closeTime, abandonedThresholdMinutes, zaloRecipientIds.',
        ],
      },
      correlationId: 'mock-manager-keys',
    });
  if (body.closeTime <= body.openTime)
    return response.status(400).json({
      title: 'Bad Request',
      errors: { closeTime: ['Giờ đóng phải sau giờ mở.'] },
      correlationId: 'mock-manager-time',
    });
  Object.assign(managerView, body);
  return response.json(managerView);
});
// Fixture SSR cho trạng thái thanh toán; chỉ tồn tại trong harness E2E, không đưa vào ứng dụng.
app.get('/api/v1/orders/:code', (request, response) => {
  const states = {
    BTMEXP234: ['Cancelled', 'Unpaid', 'Expired'],
    BTMCAN234: ['Cancelled', 'LatePaid', 'ByCustomer'],
    BTMLAT234: ['Paid', 'LatePaid', null],
  };
  const state = states[request.params.code];
  if (!state) return response.status(404).json({ title: 'Not Found' });
  return response.set('Cache-Control', 'no-store').json({
    order: {
      id: '019a5dc0-0001-7000-8000-000000000020',
      code: request.params.code,
      branchId: ownerBranches[0].id,
      branchName: ownerBranches[0].name,
      status: state[0],
      paymentStatus: state[1],
      cancellationKind: state[2],
      isNextDay: false,
      deliveryDate: '2026-11-25',
      distanceKm: null,
      itemsTotal: 40000,
      expiresAt: '2026-01-01T00:15:00Z',
      latePayment: state[1] === 'LatePaid',
      paidAt: state[1] === 'LatePaid' ? '2026-01-01T00:16:00Z' : null,
      items: [{ dishName: 'Xôi gà', quantity: 1, unitPrice: 40000, lineTotal: 40000 }],
      createdAt: '2026-01-01T00:00:00Z',
      customerName: null,
      customerPhone: null,
      deliveryAddress: null,
      note: null,
    },
    payment: null,
  });
});
app.use('/admin', express.static(resolve('dist/admin/browser')));
app.get('/admin/{*path}', (_request, response) =>
  response.sendFile(resolve('dist/admin/browser/index.html')),
);
const server = app.listen(18080, '127.0.0.1');
const customer = spawn(process.execPath, ['dist/customer/server/server.mjs'], {
  env: {
    ...process.env,
    PORT: '14000',
    API_INTERNAL_URL: 'http://127.0.0.1:18080',
    SITE_URL: 'http://localhost:14000',
    NG_ALLOWED_HOSTS: 'localhost,127.0.0.1',
  },
  stdio: 'inherit',
});
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      ready = (await fetch('http://127.0.0.1:14000/healthz')).ok;
    } catch {
      /* Server is starting; retry within the bounded startup deadline. */
    }
    if (ready) break;
    await setTimeout(100);
  }
  if (!ready) throw new Error('SSR startup timed out.');
  const test = spawn(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        E2E_CUSTOMER_URL: 'http://127.0.0.1:14000',
        E2E_ADMIN_URL: 'http://127.0.0.1:18080/admin/',
      },
    },
  );
  process.exitCode = await new Promise((resolveCode, reject) => {
    test.on('error', reject);
    test.on('exit', (code) => resolveCode(code ?? 1));
  });
} finally {
  customer.kill();
  server.closeAllConnections();
  server.close();
}
