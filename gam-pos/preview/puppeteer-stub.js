// Bản xem thử chạy trong trình duyệt, không có trình duyệt ẩn của Cloudflare
export default { launch() { throw new Error('Bản xem thử không mở được trình duyệt ẩn, chỉ chạy trên máy chủ thật'); } };
