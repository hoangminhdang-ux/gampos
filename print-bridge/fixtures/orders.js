// Du lieu gia lap tem dan ly: 5 don mau, moi ly mot tem (1/2, 2/2...).

export const DEFAULT_PRINTER_ID = 'apos-bar-01';

export const orders = [
  {
    tenant_id: 'gam', branch_id: 'gam-binh-thanh', printer_id: 'apos-bar-01',
    store_name: 'GAM COFFEE - Chi nhánh Bình Thạnh',
    order_id: 'HD-20261224-108', order_code: '#HD-20261224-108',
    created_at: '2026-12-24T09:15:00+07:00', whatsapp_channel: 'GAM Bình Thạnh - Bar',
    cups: [
      { item_name: 'Trà sữa Oolong Rang', size: 'L', sugar: '70% đường', ice: '50% đá', toppings: ['Trân châu trắng'], note: 'Ít ngọt' },
      { item_name: 'Trà đào cam sả', size: 'M', sugar: '100% đường', ice: '100% đá', toppings: ['Đào miếng'], note: '' },
    ],
  },
  {
    tenant_id: 'the-nest', branch_id: 'the-nest-farm', printer_id: 'apos-bar-01',
    store_name: 'The Nest Stay / Farm',
    order_id: 'ORD-209', order_code: '#ORD-209',
    created_at: '2026-12-24T07:42:00+07:00', whatsapp_channel: 'The Nest - Quầy bar',
    cups: [
      { item_name: 'Cà phê muối', size: '', service: 'Mang đi', sugar: '', ice: 'Không đá', toppings: [], note: '' },
    ],
  },
  {
    tenant_id: 'gam', branch_id: 'gam-thu-duc', printer_id: 'apos-bar-01',
    store_name: 'GAM COFFEE - Chi nhánh Thủ Đức',
    order_id: 'HD-20261224-221', order_code: '#HD-20261224-221',
    created_at: '2026-12-24T14:03:00+07:00', whatsapp_channel: 'GAM Thủ Đức - Bar',
    cups: [
      { item_name: 'Bạc xỉu đá', size: 'M', sugar: '50% đường', ice: 'Ít đá', toppings: [], note: 'Khách quen, pha đậm' },
      { item_name: 'Bạc xỉu đá', size: 'M', sugar: '50% đường', ice: 'Ít đá', toppings: [], note: 'Khách quen, pha đậm' },
      { item_name: 'Matcha Latte Yến Mạch', size: 'L', sugar: '30% đường', ice: 'Đá riêng', toppings: ['Kem cheese', 'Trân châu đen'], note: 'Dị ứng sữa bò, chỉ dùng sữa yến mạch' },
    ],
  },
  {
    tenant_id: 'gam', branch_id: 'gam-binh-thanh', printer_id: 'apos-bar-01',
    store_name: 'GAM COFFEE - Chi nhánh Bình Thạnh',
    order_id: 'GF-58213-771', order_code: '#GF-58213-771',
    created_at: '2026-12-24T11:27:00+07:00', whatsapp_channel: 'GAM Bình Thạnh - Bar',
    cups: [
      { item_name: 'Trà vải hoa hồng', size: 'L', service: 'GrabFood', sugar: '70% đường', ice: '50% đá', toppings: ['Vải ngâm', 'Thạch hoa hồng'], note: 'Không ống hút nhựa' },
    ],
  },
  {
    tenant_id: 'the-nest', branch_id: 'the-nest-stay', printer_id: 'apos-bar-01',
    store_name: 'The Nest Stay / Farm',
    order_id: 'ORD-214', order_code: '#ORD-214',
    created_at: '2026-12-24T16:50:00+07:00', whatsapp_channel: 'The Nest - Quầy bar',
    cups: [
      { item_name: 'Sinh tố bơ sầu riêng', size: 'L', service: 'Phòng 204', sugar: 'Không đường', ice: '', toppings: ['Dừa khô'], note: 'Mang lên phòng trước 17h' },
      { item_name: 'Nước ép cần tây táo xanh', size: 'M', service: 'Phòng 204', sugar: 'Không đường', ice: 'Không đá', toppings: [], note: '' },
    ],
  },
];

// Trai phang thanh danh sach tem (moi ly 1 tem).
export const labels = orders.flatMap((o) => o.cups.map((cup, i) => ({
  title: `${o.order_code} · ${cup.item_name} · Tem ${i + 1}/${o.cups.length} · ${o.store_name}`,
  order: o,
  payload: {
    store_name: o.store_name,
    order_code: o.order_code,
    item_name: cup.item_name,
    size: cup.size || '',
    service: cup.service || '',
    sugar: cup.sugar || '',
    ice: cup.ice || '',
    toppings: cup.toppings || [],
    note: cup.note || '',
    created_at: o.created_at,
    label_index: i + 1,
    label_total: o.cups.length,
  },
})));

// Tao body cho POST /api/jobs cua Cloud Print.
// idempotency_key mac dinh co dinh theo don + tem + target; them keySuffix de tao job moi.
export function buildJob(index, { target, printer_id, whatsapp_channel, idempotency_key, keySuffix } = {}) {
  const label = labels[index];
  if (!label) throw new Error(`Khong co fixture so ${index} (0..${labels.length - 1})`);
  const { order, payload } = label;
  const baseKey = `${order.order_id}:${payload.label_index}/${payload.label_total}:${target}`;
  return {
    tenant_id: order.tenant_id,
    branch_id: order.branch_id,
    printer_id: printer_id || order.printer_id || DEFAULT_PRINTER_ID,
    order_id: order.order_id,
    idempotency_key: idempotency_key || (keySuffix ? `${baseKey}:${keySuffix}` : baseKey),
    job_type: 'label',
    target,
    whatsapp_channel: whatsapp_channel ?? order.whatsapp_channel,
    payload,
  };
}
