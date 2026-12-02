// Builds a tiny but real XLSX (zip + SpreadsheetML) shaped like Ofgem's
// "1a Default tariff cap" tab, so the tests run the true reader, offline.

import { crc32, deflateRawSync } from 'node:zlib';

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content, method] of files) {
    const nameBuffer = Buffer.from(name);
    const raw = Buffer.from(content);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc32(raw), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuffer, data);
    centrals.push(central, nameBuffer);
    offset += 30 + nameBuffer.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

// [section label, factor applied to its levels, so each payment method differs].
export const SECTIONS = [
  ['Other Payment Method', 1],
  ['Standard Credit', 1.1],
  ['PPM', 1.2],
];

// Region rows: [label, [elecSingleNil, elecSingleBench, multiNil, multiBench, gasNil, gasBench]].

export const REGION_ROWS = [
  ['London', [151.35, 978.31, 151.2, 1226.69, 98.26, 1105.93]],
  ['N Wales and Mersey', [242.05, 1102.97, 241.78, 1360.82, 98.28, 1084.18]],
];

const GB_AVERAGE = [196.25, 1013.51, 196.02, 1261.73, 98.28, 1089.69];

/**
 * @param {{ period?: string, gasVat?: number }} options
 */
export function buildWorkbook({ period = 'January 2027 - March 2027', gasVat = 1.05 } = {}) {
  const strings = [];
  const index = (text) => {
    if (!strings.includes(text)) strings.push(text);
    return strings.indexOf(text);
  };
  const text = (ref, value) => `<c r="${ref}" t="s"><v>${index(value)}</v></c>`;
  const number = (ref, value) => `<c r="${ref}"><v>${value}</v></c>`;
  const columns = ['C', 'D', 'E', 'F', 'G', 'H'];
  const rows = [];
  let row = 6;
  rows.push(
    `<row r="6">${text('B6', '28AD Charge Restriction Period:')}${text('C6', period)}</row>`,
  );
  for (const [sectionLabel] of SECTIONS) {
    row += 4;
    rows.push(`<row r="${row}">${text(`B${row}`, sectionLabel)}</row>`);
    row += 1;
    rows.push(
      `<row r="${row}">${text(`B${row}`, 'Charge Restriction Region')}${text(`C${row}`, 'Nil')}</row>`,
    );
    const factor = SECTIONS.find(([label]) => label === sectionLabel)[1];
    const lines = [
      ...REGION_ROWS,
      ['GB average', GB_AVERAGE],
      ['GB average, inc VAT', GB_AVERAGE.map((v, i) => v * (i < 4 ? 1 : gasVat))],
    ];
    for (const [label, values] of lines) {
      row += 1;
      rows.push(
        `<row r="${row}">${text(`B${row}`, label)}${columns
          .map((column, i) => number(`${column}${row}`, values[i] * factor))
          .join('')}</row>`,
      );
    }
  }
  const sheet = `<?xml version="1.0"?><worksheet><sheetData>${rows.join('')}</sheetData></worksheet>`;
  const shared = `<sst>${strings.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`;
  const workbook =
    '<workbook><sheets><sheet name="Notes" sheetId="1" r:id="rId1"/>' +
    '<sheet name="1a Default tariff cap" sheetId="19" r:id="rId2"/></sheets></workbook>';
  const rels =
    '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Target="worksheets/sheet4.xml"/></Relationships>';
  return zip([
    ['xl/workbook.xml', workbook, 8],
    ['xl/_rels/workbook.xml.rels', rels, 0],
    ['xl/sharedStrings.xml', shared, 8],
    ['xl/worksheets/sheet1.xml', '<worksheet/>', 8],
    ['xl/worksheets/sheet4.xml', sheet, 8],
  ]);
}

const PAGE = (folder) =>
  `<a href="/sites/default/files/${folder}/default-tariff-cap-level.xlsx">cap</a>` +
  '<a href="/sites/default/files/2026-08/Default-tariff-cap-level-v1.31.xlsx">old</a>' +
  '<a href="https://evil.example/2030-01/default-tariff-cap-level.xlsx">x</a>';

/** A fetch double serving the page and the workbook; counts the downloads. */
export function createFakeFetch({ period, failing = false } = {}) {
  const calls = { page: 0, workbook: 0 };
  const fetchImpl = async (url) => {
    if (failing) return { ok: false, status: 503 };
    if (String(url).endsWith('default-tariff-levels')) {
      calls.page += 1;
      return { ok: true, status: 200, text: async () => PAGE('2026-11') };
    }
    calls.workbook += 1;
    const file = buildWorkbook({ period });
    return { ok: true, status: 200, arrayBuffer: async () => file };
  };
  return { fetchImpl, calls };
}
