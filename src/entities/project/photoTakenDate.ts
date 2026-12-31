export type TakenDateSource = 'exif' | 'filename' | 'file_modified' | 'fallback';

export interface ExtractedTakenDateResult {
  takenAt: string;
  source: TakenDateSource;
}

const HEADER_SLICE_BYTES = 256 * 1024; // 256 KB covers EXIF/XMP headers of JPEG, PNG, WebP, HEIC
const MIN_VALID_YEAR = 2000;
const MAX_VALID_YEAR = 2100;

export function formatLocalIsoDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < MIN_VALID_YEAR ||
    year > MAX_VALID_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

export function normalizeIsoDate(raw?: string | null): string | null {
  const trimmed = raw?.trim().slice(0, 10) ?? '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return trimmed;
}

function parseExifOrIsoDateString(raw: string): string | null {
  const match = /(\d{4})[:\-](\d{2})[:\-](\d{2})/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || start >= bytes.length || length <= 0) return '';
  const end = Math.min(bytes.length, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    const code = bytes[i];
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function readIfdStringValue(
  bytes: Uint8Array,
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  count: number,
  littleEndian: boolean
): string {
  if (count <= 0 || count > 64) return '';
  if (count <= 4) {
    return readAscii(bytes, entryOffset + 8, count);
  }
  const relativeOffset = view.getUint32(entryOffset + 8, littleEndian);
  const absOffset = tiffStart + relativeOffset;
  if (absOffset < tiffStart || absOffset >= bytes.length) return '';
  return readAscii(bytes, absOffset, count);
}

function parseTiffExifDate(bytes: Uint8Array, tiffStart: number): string | null {
  if (tiffStart < 0 || tiffStart + 8 > bytes.length) return null;
  const b0 = bytes[tiffStart];
  const b1 = bytes[tiffStart + 1];
  let littleEndian: boolean;
  if (b0 === 0x49 && b1 === 0x49) {
    littleEndian = true;
  } else if (b0 === 0x4d && b1 === 0x4d) {
    littleEndian = false;
  } else {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) {
    return null;
  }

  const ifd0Relative = view.getUint32(tiffStart + 4, littleEndian);
  const ifd0Offset = tiffStart + ifd0Relative;
  if (ifd0Offset < tiffStart + 8 || ifd0Offset + 2 > bytes.length) return null;

  let dateTimeOriginal: string | null = null;
  let dateTimeDigitized: string | null = null;
  let dateTimeModify: string | null = null;
  let exifIfdOffset: number | null = null;

  const readIfd = (ifdOffset: number, isExifSubIfd: boolean) => {
    if (ifdOffset < tiffStart || ifdOffset + 2 > bytes.length) return;
    const entryCount = view.getUint16(ifdOffset, littleEndian);
    if (entryCount > 512) return;
    const entriesStart = ifdOffset + 2;
    for (let i = 0; i < entryCount; i++) {
      const entryOffset = entriesStart + i * 12;
      if (entryOffset + 12 > bytes.length) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      const type = view.getUint16(entryOffset + 2, littleEndian);
      const count = view.getUint32(entryOffset + 4, littleEndian);

      if (!isExifSubIfd && tag === 0x8769 && (type === 4 || type === 13) && count >= 1) {
        const rel = view.getUint32(entryOffset + 8, littleEndian);
        const abs = tiffStart + rel;
        if (abs > tiffStart && abs < bytes.length) {
          exifIfdOffset = abs;
        }
        continue;
      }

      if (type !== 2) continue; // ASCII string
      if (isExifSubIfd && tag === 0x9003 && !dateTimeOriginal) {
        dateTimeOriginal = parseExifOrIsoDateString(
          readIfdStringValue(bytes, view, tiffStart, entryOffset, count, littleEndian)
        );
      } else if (isExifSubIfd && tag === 0x9004 && !dateTimeDigitized) {
        dateTimeDigitized = parseExifOrIsoDateString(
          readIfdStringValue(bytes, view, tiffStart, entryOffset, count, littleEndian)
        );
      } else if (!isExifSubIfd && tag === 0x0132 && !dateTimeModify) {
        dateTimeModify = parseExifOrIsoDateString(
          readIfdStringValue(bytes, view, tiffStart, entryOffset, count, littleEndian)
        );
      }
    }
  };

  readIfd(ifd0Offset, false);
  if (exifIfdOffset !== null) {
    readIfd(exifIfdOffset, true);
  }

  return dateTimeOriginal ?? dateTimeDigitized ?? dateTimeModify;
}

function parseXmpDate(text: string): string | null {
  const patterns = [
    /exif:DateTimeOriginal\s*[=>]\s*["']?([^"'<\s]+)/i,
    /xmp:CreateDate\s*[=>]\s*["']?([^"'<\s]+)/i,
    /photoshop:DateCreated\s*[=>]\s*["']?([^"'<\s]+)/i,
    /tiff:DateTime\s*[=>]\s*["']?([^"'<\s]+)/i,
  ];
  for (const re of patterns) {
    const match = re.exec(text);
    if (match?.[1]) {
      const parsed = parseExifOrIsoDateString(match[1]);
      if (parsed) return parsed;
    }
  }
  return null;
}

function hasPrefixAt(bytes: Uint8Array, offset: number, ascii: string): boolean {
  if (offset < 0 || offset + ascii.length > bytes.length) return false;
  for (let i = 0; i < ascii.length; i++) {
    if (bytes[offset + i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

function parseJpegMetadataDate(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  let xmpFallback: string | null = null;

  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    offset += 1;

    // SOS (0xDA) or EOI (0xD9) means image scan started
    if (marker === 0xda || marker === 0xd9) break;
    // Standalone markers without length
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }
    if (offset + 2 > bytes.length) break;
    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2) break;
    const segDataStart = offset + 2;
    const segEnd = Math.min(bytes.length, offset + segmentLength);

    if (marker === 0xe1) {
      if (
        segDataStart + 6 <= segEnd &&
        hasPrefixAt(bytes, segDataStart, 'Exif') &&
        bytes[segDataStart + 4] === 0 &&
        bytes[segDataStart + 5] === 0
      ) {
        const exifDate = parseTiffExifDate(bytes, segDataStart + 6);
        if (exifDate) return exifDate;
      } else if (
        !xmpFallback &&
        hasPrefixAt(bytes, segDataStart, 'http://ns.adobe.com/xap/1.0/\0')
      ) {
        const xmpStr = new TextDecoder('utf-8', { fatal: false }).decode(
          bytes.subarray(segDataStart + 29, segEnd)
        );
        xmpFallback = parseXmpDate(xmpStr);
      }
    }

    offset = segEnd;
  }

  return xmpFallback;
}

function parsePngMetadataDate(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let textFallback: string | null = null;

  while (offset + 12 <= bytes.length) {
    const chunkLen = view.getUint32(offset, false);
    const chunkType = readAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(bytes.length, dataStart + chunkLen);

    if (chunkType === 'eXIf') {
      const exifDate = parseTiffExifDate(bytes, dataStart);
      if (exifDate) return exifDate;
    } else if (!textFallback && (chunkType === 'tEXt' || chunkType === 'iTXt')) {
      const text = new TextDecoder('utf-8', { fatal: false }).decode(
        bytes.subarray(dataStart, dataEnd)
      );
      if (/xmp|DateTimeOriginal|CreateDate|Creation Time/i.test(text)) {
        textFallback = parseXmpDate(text) ?? parseExifOrIsoDateString(text);
      }
    } else if (chunkType === 'IEND') {
      break;
    }

    offset = dataStart + chunkLen + 4;
  }

  return textFallback;
}

function parseWebpMetadataDate(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let xmpFallback: string | null = null;

  while (offset + 8 <= bytes.length) {
    const fourCC = readAscii(bytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(bytes.length, dataStart + chunkSize);

    if (fourCC === 'EXIF') {
      const exifOffset =
        hasPrefixAt(bytes, dataStart, 'Exif') &&
        bytes[dataStart + 4] === 0 &&
        bytes[dataStart + 5] === 0
          ? dataStart + 6
          : dataStart;
      const exifDate = parseTiffExifDate(bytes, exifOffset);
      if (exifDate) return exifDate;
    } else if (!xmpFallback && fourCC === 'XMP ') {
      const xmpStr = new TextDecoder('utf-8', { fatal: false }).decode(
        bytes.subarray(dataStart, dataEnd)
      );
      xmpFallback = parseXmpDate(xmpStr);
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    offset = dataStart + paddedSize;
  }

  return xmpFallback;
}

function scanEmbeddedExifOrXmpDate(bytes: Uint8Array): string | null {
  // Scan for "Exif\0\0" followed by TIFF header (covers HEIC/AVIF/TIFF containers)
  for (let i = 0; i + 14 <= bytes.length; i++) {
    if (
      bytes[i] === 0x45 &&
      bytes[i + 1] === 0x78 &&
      bytes[i + 2] === 0x69 &&
      bytes[i + 3] === 0x66 &&
      bytes[i + 4] === 0 &&
      bytes[i + 5] === 0
    ) {
      const parsed = parseTiffExifDate(bytes, i + 6);
      if (parsed) return parsed;
    }
  }
  // Check raw TIFF header at start of buffer
  const directTiff = parseTiffExifDate(bytes, 0);
  if (directTiff) return directTiff;

  // Scan for XMP date attributes in header text
  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  return parseXmpDate(decoded);
}

/**
 * Extracts a YYYY-MM-DD capture date from embedded EXIF/XMP metadata
 * in JPEG, PNG, WebP, TIFF, or HEIC/AVIF byte buffers.
 */
export function parseImageMetadataTakenDate(buffer: ArrayBuffer): string | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 12) return null;

  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return parseJpegMetadataDate(bytes) ?? scanEmbeddedExifOrXmpDate(bytes);
  }
  // PNG
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return parsePngMetadataDate(bytes);
  }
  // WebP
  if (hasPrefixAt(bytes, 0, 'RIFF') && hasPrefixAt(bytes, 8, 'WEBP')) {
    return parseWebpMetadataDate(bytes);
  }
  // HEIC / AVIF / TIFF / Other containers
  return scanEmbeddedExifOrXmpDate(bytes);
}

/**
 * Extracts a YYYY-MM-DD date encoded in common camera/app filenames such as
 * `IMG_20261224_143012.jpg`, `PXL_20261224_081500.jpg`, `IMG-20261224-WA0001.jpg`,
 * `WhatsApp Image 2026-12-24 at 10.00.00.jpeg`, or `2026_12_24_site.png`.
 */
export function parseDateFromFilename(fileName: string): string | null {
  const clean = fileName.trim();
  if (!clean) return null;

  const compactMatch =
    /(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/.exec(
      clean
    );
  if (compactMatch) {
    const y = Number(compactMatch[1]);
    const m = Number(compactMatch[2]);
    const d = Number(compactMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
    }
  }

  const separatedMatch =
    /(?:^|[^0-9])(20\d{2})[-_.](0[1-9]|1[0-2])[-_.](0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/.exec(
      clean
    );
  if (separatedMatch) {
    const y = Number(separatedMatch[1]);
    const m = Number(separatedMatch[2]);
    const d = Number(separatedMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return `${separatedMatch[1]}-${separatedMatch[2]}-${separatedMatch[3]}`;
    }
  }

  return null;
}

/**
 * Resolves the best-effort YYYY-MM-DD date a photo was taken, checking:
 * 1. Embedded EXIF/XMP metadata (`DateTimeOriginal` / `DateTimeDigitized` / `ModifyDate`)
 * 2. Capture timestamp encoded in the filename (`IMG_YYYYMMDD_...`, `YYYY-MM-DD`, etc.)
 * 3. Browser `file.lastModified` timestamp
 * 4. Explicit `fallbackDate` (or today's local ISO date)
 */
export async function extractImageTakenDateIso(
  file: Pick<File, 'name' | 'lastModified' | 'size' | 'slice'>,
  fallbackDate?: string
): Promise<ExtractedTakenDateResult> {
  try {
    if (typeof file.slice === 'function' && file.size > 0) {
      const slice = file.slice(0, Math.min(file.size, HEADER_SLICE_BYTES));
      if (typeof slice.arrayBuffer === 'function') {
        const buffer = await slice.arrayBuffer();
        const exifDate = parseImageMetadataTakenDate(buffer);
        if (exifDate) {
          return { takenAt: exifDate, source: 'exif' };
        }
      }
    }
  } catch {
    // Non-fatal: continue to filename / lastModified fallback
  }

  const nameDate = parseDateFromFilename(file.name);
  if (nameDate) {
    return { takenAt: nameDate, source: 'filename' };
  }

  if (Number.isFinite(file.lastModified) && file.lastModified > 0) {
    const parsed = new Date(file.lastModified);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.getFullYear() >= MIN_VALID_YEAR &&
      parsed.getFullYear() <= MAX_VALID_YEAR
    ) {
      return { takenAt: formatLocalIsoDate(parsed), source: 'file_modified' };
    }
  }

  const cleanFallback = normalizeIsoDate(fallbackDate);
  if (cleanFallback) {
    return { takenAt: cleanFallback, source: 'fallback' };
  }

  return { takenAt: formatLocalIsoDate(new Date()), source: 'fallback' };
}
