// -----------------------------------------------------------------------------
// Minimal XLSX reader (zip + SpreadsheetML), written with node:zlib only: the
// SDK must stay the one runtime dependency of the integration.
//
// It reads ONE worksheet, by name, into a Map "B14" -> string | number. That
// is all the Ofgem workbook needs. Zip64, encryption and multi-disk archives
// are out of scope (the Ofgem file is a plain 5 MB zip).
// -----------------------------------------------------------------------------

import { inflateRawSync } from 'node:zlib';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

// Entries of the central directory: name -> { method, compressedSize, offset }.
function listEntries(buffer) {
  let eocd = -1;
  // The end record is 22 bytes plus an optional comment of at most 65535.
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 65535); i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new Error('Not a zip archive');
  }
  const count = buffer.readUInt16LE(eocd + 10);
  let pos = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let n = 0; n < count; n += 1) {
    if (buffer.readUInt32LE(pos) !== CENTRAL_SIGNATURE) {
      throw new Error('Corrupted zip directory');
    }
    const nameLength = buffer.readUInt16LE(pos + 28);
    const extraLength = buffer.readUInt16LE(pos + 30);
    const commentLength = buffer.readUInt16LE(pos + 32);
    entries.set(buffer.toString('utf8', pos + 46, pos + 46 + nameLength), {
      method: buffer.readUInt16LE(pos + 10),
      compressedSize: buffer.readUInt32LE(pos + 20),
      offset: buffer.readUInt32LE(pos + 42),
    });
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function readEntry(buffer, entries, name) {
  const entry = entries.get(name);
  if (!entry) {
    throw new Error(`Missing "${name}" in the workbook`);
  }
  if (buffer.readUInt32LE(entry.offset) !== LOCAL_SIGNATURE) {
    throw new Error('Corrupted zip entry');
  }
  const start =
    entry.offset +
    30 +
    buffer.readUInt16LE(entry.offset + 26) +
    buffer.readUInt16LE(entry.offset + 28);
  const data = buffer.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) {
    return data.toString('utf8');
  }
  if (entry.method === 8) {
    return inflateRawSync(data).toString('utf8');
  }
  throw new Error(`Unsupported zip compression ${entry.method}`);
}

function decodeXml(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, code) => {
    switch (code.toLowerCase()) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default:
        return String.fromCodePoint(
          code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10),
        );
    }
  });
}

function attributesOf(tag) {
  const attributes = {};
  for (const [, key, value] of tag.matchAll(/([\w:]+)="([^"]*)"/g)) {
    attributes[key] = decodeXml(value);
  }
  return attributes;
}

function textOf(xml) {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join('');
}

/**
 * Read one worksheet of an XLSX file.
 * @param {Buffer} buffer the file
 * @param {string} sheetName the tab name, e.g. "1a Default tariff cap"
 * @returns {Map<string, string | number>} cell reference -> value (empty cells omitted)
 */
export function readSheet(buffer, sheetName) {
  const entries = listEntries(buffer);

  const workbook = readEntry(buffer, entries, 'xl/workbook.xml');
  const sheet = [...workbook.matchAll(/<sheet\s[^>]*>/g)]
    .map((m) => attributesOf(m[0]))
    .find((attributes) => attributes.name === sheetName);
  if (!sheet) {
    throw new Error(`No worksheet named "${sheetName}"`);
  }

  const rels = readEntry(buffer, entries, 'xl/_rels/workbook.xml.rels');
  const relationship = [...rels.matchAll(/<Relationship\s[^>]*>/g)]
    .map((m) => attributesOf(m[0]))
    .find((attributes) => attributes.Id === sheet['r:id']);
  if (!relationship) {
    throw new Error(`No relationship for worksheet "${sheetName}"`);
  }
  const target = relationship.Target.startsWith('/')
    ? relationship.Target.slice(1)
    : `xl/${relationship.Target}`;

  const shared = entries.has('xl/sharedStrings.xml')
    ? [...readEntry(buffer, entries, 'xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(
        (m) => textOf(m[1]),
      )
    : [];

  const cells = new Map();
  const xml = readEntry(buffer, entries, target);
  for (const match of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, openTag, inner] = match;
    if (!inner) {
      continue;
    }
    const { r, t } = attributesOf(`<c ${openTag}`);
    const raw = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
    if (t === 'inlineStr') {
      cells.set(r, textOf(inner));
    } else if (raw === undefined) {
      continue;
    } else if (t === 's') {
      cells.set(r, shared[Number(raw)] ?? '');
    } else if (t === 'str') {
      cells.set(r, decodeXml(raw));
    } else if (t === undefined || t === 'n') {
      cells.set(r, Number(raw));
    }
  }
  return cells;
}
