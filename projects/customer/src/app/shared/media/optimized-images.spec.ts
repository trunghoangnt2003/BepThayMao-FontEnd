import { optimizedImageUrl } from './optimized-images';

it('uses the compressed copy of a bundled photograph', () => {
  expect(optimizedImageUrl('/images/mon/xoi-ga-hop.jpg')).toBe('/images/mon/xoi-ga-hop.webp');
});

it.each(['/media/mon/upload.webp', 'https://example.com/photo.jpg', '/images/new-photo.jpg'])(
  'preserves the URL of an image outside the bundled manifest: %s',
  (url) => {
    expect(optimizedImageUrl(url)).toBe(url);
  },
);
