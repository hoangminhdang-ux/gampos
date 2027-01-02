// Toan bo selector WhatsApp Web gom ve mot cho. Khi WhatsApp doi DOM, chi can sua file nay.
// Moi muc la danh sach CSS thay the nhau (phan cach bang dau phay), khop cai nao dung cai do.
const q = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

export const S = {
  // Da dang nhap xong va hien danh sach chat.
  ready: '#pane-side, #side',
  // O tim kiem chat o cot trai.
  searchBox: '#side div[contenteditable="true"], #side input[type="text"], [aria-label="Search input textbox"]',
  // Dong ket qua co ten khop CHINH XAC ten channel/chat.
  chatListTitle: (name) => `#pane-side span[title="${q(name)}"], #side span[title="${q(name)}"]`,
  // Khung chat dang mo.
  chatHeader: '#main header',
  composer: '#main footer div[contenteditable="true"]',
  // Nut dinh kem (dau + / kep giay).
  attachButton: [
    '#main footer [data-icon="plus-rounded"]',
    '#main footer [data-icon="plus"]',
    '#main footer [data-icon="attach-menu-plus"]',
    '#main footer [data-icon="clip"]',
    '#main footer [aria-label="Attach"]',
    '#main footer [title="Attach"]',
    '#main footer [aria-label="Đính kèm"]',
    '#main footer [title="Đính kèm"]',
  ].join(', '),
  // Muc "Photos & videos" trong menu dinh kem. Bam vao day se mo hop chon file (bridge chan lai va nap file).
  // KHONG set thang vao input[type=file] co san: cac input do thuoc "New sticker", se mo trinh tao sticker.
  photoMenuItem: [
    '[aria-label="Photos & videos"]',
    '[aria-label="Ảnh và video"]',
    '[aria-label="Ảnh & video"]',
    '[role="menuitem"]:has-text("Photos & videos")',
    '[role="menuitem"]:has-text("Ảnh")',
  ].join(', '),
  // Hop thoai dang mo (xem truoc anh, tao sticker...) va nut dong cua no.
  dialogClose: '[role="dialog"] [aria-label="Close"], [role="dialog"] [aria-label="Đóng"]',
  // Man hinh xem truoc anh dang mo (co o chu thich hoac nut bo dinh kem).
  previewOpen: '[aria-label="Remove attachment"], [contenteditable="true"][aria-label="Add a caption"], [contenteditable="true"][aria-label="Thêm chú thích"]',
  captionBox: '[contenteditable="true"][aria-label="Add a caption"], [contenteditable="true"][aria-label="Thêm chú thích"]',
  // Nut gui trong man hinh xem truoc anh: nhan la "Send 1 selected".
  sendButton: [
    '[aria-label^="Send "][aria-label$="selected"]',
    '[aria-label="Send"]',
    '[aria-label^="Gửi "]',
    '[aria-label="Gửi"]',
    '[data-icon="send"]',
    '[data-icon="wa-wds-send"]',
  ].join(', '),
  // Nut dong man hinh xem truoc (khong nam trong role=dialog).
  previewClose: '[aria-label="Close"], [aria-label="Đóng"]',
  // Hop hoi "bo tin chua gui?" neu co.
  discardButton: '[role="dialog"] button:has-text("Discard"), [role="dialog"] button:has-text("Hủy bỏ")',
};
