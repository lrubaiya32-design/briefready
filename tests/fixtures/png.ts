import { crc32 } from "node:zlib";

/** A tiny valid PNG (1x1) with an optional tEXt "Description" chunk. */
export function pngWithText(text?: string): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    Buffer.from(data).copy(out, 8);
    out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "latin1"), Buffer.from(data)])) >>> 0, 8 + data.length);
    return out;
  };
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]);
  const parts = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr)];
  if (text !== undefined) {
    parts.push(chunk("tEXt", Buffer.concat([Buffer.from("Description\0", "latin1"), Buffer.from(text, "latin1")])));
  }
  parts.push(chunk("IEND", new Uint8Array()));
  return new Uint8Array(Buffer.concat(parts));
}
