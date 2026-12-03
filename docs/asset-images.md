# Ảnh tĩnh và kiểm LCP

Ảnh gốc trong `public/images/mon/*.jpg` và logo PNG được giữ nguyên. Chạy `npm run images:optimize` khi cập nhật ảnh tĩnh để tạo bản WebP rộng tối đa 640px cùng manifest `optimized-images.ts`; logo có bản rộng 170px cho khung 85px. Các bản WebP và manifest được commit, nên build/serve không phụ thuộc backend hoặc dịch vụ tối ưu ảnh.

Sharp là công cụ development (Apache-2.0), không được đưa vào bundle browser/SSR. Manifest chỉ đổi URL ảnh có trong repo; ảnh upload `/media/mon/*` và URL ngoài giữ nguyên. Banner đầu dùng NgOptimizedImage priority; CSS MapLibre chỉ tải khi mở bản đồ. Gateway nén JS/CSS/SVG, không nén HTML chứa dữ liệu cá nhân hay archive Range.

Khi stack dev qua Traefik đã chạy, dùng `npm run perf:lcp`. Script đo ba lần cold cache ở 375×812, latency 150ms, tải xuống 200.000 byte/s, CPU slowdown 4; trả exit khác 0 nếu LCP không nằm trong `(0, 2500]` ms. Đây là phép đo mô phỏng local, không thay cho thiết bị/mạng thật hoặc số liệu production.
