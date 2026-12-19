const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 1980-01-01, the ZIP epoch: identical input gives identical bytes. */
const DOS_DATE = 0x21;
const UTF8_NAMES = 0x0800;

/** Builds an uncompressed ZIP, which is all an .xlsx container requires. */
export function createZip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const entries = Object.entries(files).map(([name, content]) => {
    const data = encoder.encode(content);
    return { name: encoder.encode(name), data, crc: crc32(data), offset: 0 };
  });
  const bodySize = entries.reduce((sum, e) => sum + 30 + e.name.length + e.data.length, 0);
  const directorySize = entries.reduce((sum, e) => sum + 46 + e.name.length, 0);
  const output = new Uint8Array(bodySize + directorySize + 22);
  const view = new DataView(output.buffer);
  let at = 0;
  const u16 = (value: number) => {
    view.setUint16(at, value, true);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value, true);
    at += 4;
  };
  const bytes = (value: Uint8Array) => {
    output.set(value, at);
    at += value.length;
  };
  /** The fields shared by the local header and the central directory. */
  const common = (entry: (typeof entries)[number]) => {
    u16(20);
    u16(UTF8_NAMES);
    u16(0);
    u16(0);
    u16(DOS_DATE);
    u32(entry.crc);
    u32(entry.data.length);
    u32(entry.data.length);
    u16(entry.name.length);
    u16(0);
  };

  for (const entry of entries) {
    entry.offset = at;
    u32(0x04034b50);
    common(entry);
    bytes(entry.name);
    bytes(entry.data);
  }
  for (const entry of entries) {
    u32(0x02014b50);
    u16(20);
    common(entry);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(entry.offset);
    bytes(entry.name);
  }
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(entries.length);
  u16(entries.length);
  u32(directorySize);
  u32(bodySize);
  u16(0);
  return output;
}
