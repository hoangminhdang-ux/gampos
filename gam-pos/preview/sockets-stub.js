// Bản xem thử chạy trong trình duyệt, không mở được kết nối TCP: báo lỗi như khi máy in không trả lời
export const connect = () => { throw new Error('bản xem thử không gửi được tới máy in thật'); };
