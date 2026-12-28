/**
 * Zero-dependency, pure TypeScript JPEG EXIF APP1 injector.
 * Re-embeds real GPS coordinates, altitude, capture timestamp, ImageDescription,
 * and UserComment into stamped JPEGs rendered by react-native-view-shot.
 */

import { Platform } from 'react-native';
import { File } from 'expo-file-system';

export interface ExifMetadata {
  latitude?: number | null;
  longitude?: number | null;
  altitude?: number | null;
  timestamp?: Date;
  description?: string;
  userComment?: string;
  software?: string;
}

function toAsciiBytes(input: string, maxLen = 1024): number[] {
  const normalized = input
    .replace(/°/g, ' deg')
    .replace(/Δ/g, 'd')
    .replace(/Ω/g, 'ohm')
    .replace(/[·•]/g, '-')
    .replace(/[×]/g, 'x')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim()
    .slice(0, maxLen);
  const bytes: number[] = [];
  for (let i = 0; i < normalized.length; i += 1) {
    bytes.push(normalized.charCodeAt(i) & 0x7f);
  }
  bytes.push(0); // null terminator
  return bytes;
}

function formatExifDate(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}:${p(date.getMonth() + 1)}:${p(date.getDate())} ` +
    `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`
  );
}

function degToDmsRationals(deg: number): [number, number][] {
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = Math.round((mFloat - m) * 60 * 10000);
  return [
    [d, 1],
    [m, 1],
    [s, 10000],
  ];
}

interface IfdEntry {
  tag: number;
  type: number; // 1=BYTE, 2=ASCII, 4=LONG, 5=RATIONAL, 7=UNDEFINED
  count: number;
  data: number[]; // raw serialized bytes (big-endian)
}

function u16BE(v: number): number[] {
  return [(v >> 8) & 0xff, v & 0xff];
}

function u32BE(v: number): number[] {
  return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
}

function rationalsToBytes(pairs: [number, number][]): number[] {
  const out: number[] = [];
  for (const [num, den] of pairs) {
    out.push(...u32BE(Math.round(num)), ...u32BE(Math.round(den)));
  }
  return out;
}

/**
 * Serializes a single IFD starting at `baseOffset` (relative to TIFF header start).
 * Returns the serialized bytes of the IFD directory + its out-of-line data area.
 */
function serializeIfd(entries: IfdEntry[], baseOffset: number): number[] {
  const sorted = [...entries].sort((a, b) => a.tag - b.tag);
  const dirSize = 2 + sorted.length * 12 + 4;
  let dataCursor = baseOffset + dirSize;
  const out: number[] = [...u16BE(sorted.length)];
  const extra: number[] = [];

  for (const e of sorted) {
    out.push(...u16BE(e.tag), ...u16BE(e.type), ...u32BE(e.count));
    if (e.data.length <= 4) {
      out.push(...e.data);
      for (let pad = e.data.length; pad < 4; pad += 1) out.push(0);
    } else {
      out.push(...u32BE(dataCursor));
      extra.push(...e.data);
      dataCursor += e.data.length;
      if (dataCursor % 2 !== 0) {
        extra.push(0);
        dataCursor += 1;
      }
    }
  }

  out.push(...u32BE(0)); // next IFD offset = 0
  return [...out, ...extra];
}

function buildApp1Segment(meta: ExifMetadata): Uint8Array {
  const dateStr = formatExifDate(meta.timestamp ?? new Date());
  const dateBytes = toAsciiBytes(dateStr, 20);
  const softwareBytes = toAsciiBytes(meta.software ?? 'GridProof', 64);

  const hasGps =
    typeof meta.latitude === 'number' &&
    typeof meta.longitude === 'number' &&
    Number.isFinite(meta.latitude) &&
    Number.isFinite(meta.longitude);

  // Build Exif sub-IFD entries
  const exifEntries: IfdEntry[] = [
    { tag: 0x9003, type: 2, count: dateBytes.length, data: dateBytes },
    { tag: 0x9004, type: 2, count: dateBytes.length, data: dateBytes },
  ];
  if (meta.userComment && meta.userComment.trim().length > 0) {
    const commentAscii = toAsciiBytes(meta.userComment, 1024);
    // Drop trailing null for UNDEFINED ASCII payload (prefix is 'ASCII\0\0\0')
    const payload = [0x41, 0x53, 0x43, 0x49, 0x49, 0x00, 0x00, 0x00, ...commentAscii.slice(0, -1)];
    exifEntries.push({ tag: 0x9286, type: 7, count: payload.length, data: payload });
  }

  // Build GPS sub-IFD entries
  const gpsEntries: IfdEntry[] = [];
  if (hasGps) {
    const lat = meta.latitude as number;
    const lon = meta.longitude as number;
    const latRef = [lat >= 0 ? 0x4e : 0x53, 0x00]; // 'N\0' or 'S\0'
    const lonRef = [lon >= 0 ? 0x45 : 0x57, 0x00]; // 'E\0' or 'W\0'
    const latData = rationalsToBytes(degToDmsRationals(lat));
    const lonData = rationalsToBytes(degToDmsRationals(lon));
    gpsEntries.push(
      { tag: 0x0001, type: 2, count: 2, data: latRef },
      { tag: 0x0002, type: 5, count: 3, data: latData },
      { tag: 0x0003, type: 2, count: 2, data: lonRef },
      { tag: 0x0004, type: 5, count: 3, data: lonData }
    );
    if (typeof meta.altitude === 'number' && Number.isFinite(meta.altitude)) {
      const altRef = [meta.altitude < 0 ? 1 : 0];
      const altData = rationalsToBytes([[Math.round(Math.abs(meta.altitude) * 100), 100]]);
      gpsEntries.push(
        { tag: 0x0005, type: 1, count: 1, data: altRef },
        { tag: 0x0006, type: 5, count: 1, data: altData }
      );
    }
  }

  // Build IFD0 entries (with placeholder pointer offsets first to measure exact size)
  const ifd0Entries: IfdEntry[] = [
    { tag: 0x0131, type: 2, count: softwareBytes.length, data: softwareBytes },
    { tag: 0x0132, type: 2, count: dateBytes.length, data: dateBytes },
    { tag: 0x8769, type: 4, count: 1, data: [0, 0, 0, 0] },
  ];
  if (meta.description && meta.description.trim().length > 0) {
    const descBytes = toAsciiBytes(meta.description, 1024);
    ifd0Entries.push({ tag: 0x010e, type: 2, count: descBytes.length, data: descBytes });
  }
  if (hasGps) {
    ifd0Entries.push({ tag: 0x8825, type: 4, count: 1, data: [0, 0, 0, 0] });
  }

  // TIFF header is 8 bytes: 'M','M', 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08
  const ifd0Offset = 8;
  const placeholderIfd0 = serializeIfd(ifd0Entries, ifd0Offset);
  const exifOffset = ifd0Offset + placeholderIfd0.length;
  const exifBytes = serializeIfd(exifEntries, exifOffset);
  const gpsOffset = exifOffset + exifBytes.length;
  const gpsBytes = hasGps ? serializeIfd(gpsEntries, gpsOffset) : [];

  // Patch real sub-IFD offsets into IFD0 and re-serialize (byte length stays identical)
  for (const e of ifd0Entries) {
    if (e.tag === 0x8769) e.data = u32BE(exifOffset);
    if (e.tag === 0x8825) e.data = u32BE(gpsOffset);
  }
  const ifd0Bytes = serializeIfd(ifd0Entries, ifd0Offset);

  const tiff = [
    0x4d, 0x4d, // Big-endian ('MM')
    0x00, 0x2a, // TIFF magic
    ...u32BE(ifd0Offset),
    ...ifd0Bytes,
    ...exifBytes,
    ...gpsBytes,
  ];

  // Exif APP1 header: FF E1 <len:2> "Exif\0\0" <tiff>
  const app1Length = 2 + 6 + tiff.length;
  const segment = new Uint8Array(2 + app1Length);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment[2] = (app1Length >> 8) & 0xff;
  segment[3] = app1Length & 0xff;
  segment[4] = 0x45; // E
  segment[5] = 0x78; // x
  segment[6] = 0x69; // i
  segment[7] = 0x66; // f
  segment[8] = 0x00;
  segment[9] = 0x00;
  segment.set(tiff, 10);
  return segment;
}

/**
 * Injects an EXIF APP1 segment into a raw JPEG byte buffer.
 * Preserves APP0 (JFIF) if present and strips any prior Exif APP1 segment.
 */
export function injectExifIntoJpegBytes(jpeg: Uint8Array, meta: ExifMetadata): Uint8Array {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    return jpeg;
  }

  let insertPos = 2;
  let stripStart = -1;
  let stripEnd = -1;

  // Walk leading APPn segments safely
  let cursor = 2;
  while (cursor + 4 <= jpeg.length && jpeg[cursor] === 0xff) {
    const marker = jpeg[cursor + 1];
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    if (marker < 0xe0 || marker > 0xef) break;
    const segLen = (jpeg[cursor + 2] << 8) | jpeg[cursor + 3];
    if (segLen < 2 || cursor + 2 + segLen > jpeg.length) break;

    if (marker === 0xe0) {
      // Keep JFIF APP0 before our EXIF APP1
      insertPos = cursor + 2 + segLen;
    } else if (
      marker === 0xe1 &&
      segLen >= 8 &&
      jpeg[cursor + 4] === 0x45 &&
      jpeg[cursor + 5] === 0x78 &&
      jpeg[cursor + 6] === 0x69 &&
      jpeg[cursor + 7] === 0x66 &&
      jpeg[cursor + 8] === 0x00 &&
      jpeg[cursor + 9] === 0x00
    ) {
      stripStart = cursor;
      stripEnd = cursor + 2 + segLen;
    }
    cursor += 2 + segLen;
  }

  const app1 = buildApp1Segment(meta);
  if (stripStart >= 0) {
    const out = new Uint8Array(jpeg.length - (stripEnd - stripStart) + app1.length);
    out.set(jpeg.subarray(0, stripStart), 0);
    out.set(app1, stripStart);
    out.set(jpeg.subarray(stripEnd), stripStart + app1.length);
    return out;
  }

  const out = new Uint8Array(jpeg.length + app1.length);
  out.set(jpeg.subarray(0, insertPos), 0);
  out.set(app1, insertPos);
  out.set(jpeg.subarray(insertPos), insertPos + app1.length);
  return out;
}

/**
 * Reads a local JPEG file, injects real EXIF APP1 metadata, and writes it back.
 * Silently returns false on web or if any IO error occurs so captures never fail.
 */
export async function embedExifIntoFile(
  fileUri: string,
  meta: ExifMetadata
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const normalized = fileUri.startsWith('file://') ? fileUri : `file://${fileUri}`;
    const file = new File(normalized);
    if (!file.exists) return false;
    const raw = await file.bytes();
    const patched = injectExifIntoJpegBytes(raw, meta);
    if (patched === raw) return false;
    await file.write(patched);
    return true;
  } catch {
    return false;
  }
}
