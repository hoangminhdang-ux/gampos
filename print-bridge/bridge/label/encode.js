// Chuyen bitmap 1-bit thanh raw payload cho may in tem (TSPL / ZPL).

// TSPL: BITMAP x,y,width_bytes,height,mode,data — trong data bit 0 = in (den), bit 1 = trang.
export function encodeTspl(mono, printer) {
  const { width, height } = printer.label_size_mm;
  const header = [
    `SIZE ${width} mm,${height} mm`,
    `GAP ${printer.gap_mm ?? 2} mm,0 mm`,
    'DIRECTION 1',
    'CLS',
    `BITMAP 0,0,${mono.bytesPerRow},${mono.height},0,`,
  ].join('\r\n');
  const data = Buffer.alloc(mono.bits.length);
  for (let i = 0; i < data.length; i++) data[i] = ~mono.bits[i] & 0xff;
  return Buffer.concat([Buffer.from(header, 'ascii'), data, Buffer.from('\r\nPRINT 1,1\r\n', 'ascii')]);
}

// ZPL: ^GFA,tong_byte,tong_byte,byte_moi_dong,hex — bit 1 = den.
export function encodeZpl(mono) {
  const total = mono.bits.length;
  const zpl = `^XA^PW${mono.width}^LL${mono.height}^LH0,0^FO0,0^GFA,${total},${total},${mono.bytesPerRow},${mono.bits.toString('hex').toUpperCase()}^FS^PQ1^XZ\r\n`;
  return Buffer.from(zpl, 'ascii');
}

// protocol "raw": gui nguyen payload.raw_base64 neu job co; khong thi dung TSPL bitmap.
export function encodeForPrinter(mono, printer, payload) {
  if (printer.protocol === 'zpl') return { data: encodeZpl(mono), format: 'zpl' };
  if (printer.protocol === 'raw' && payload?.raw_base64) {
    return { data: Buffer.from(payload.raw_base64, 'base64'), format: 'raw' };
  }
  return { data: encodeTspl(mono, printer), format: 'tspl' };
}
