// -----------------------------------------------------------------------------
// Ofgem data source.
//
// Ofgem has no API: the regional price cap levels are published as a workbook
// ("default-tariff-cap-level.xlsx") linked from the "default tariff levels"
// page, with a new file (and a new URL) every quarter. This module finds the
// current file, reads its "1a Default tariff cap" tab, and turns the levels
// into the unit rates and daily standing charges people know.
//
// The tab gives, per payment method and region, for each fuel and metering
// arrangement: the cap at NIL consumption (the yearly standing charge, in
// pounds) and the cap at the BENCHMARK consumption (the yearly bill of a
// typical household). The unit rate is the difference over the typical
// consumption. VAT is applied with the factor the sheet itself publishes
// ("GB average, inc VAT" over "GB average").
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { readSheet } from './xlsx.js';

const logger = createLogger({ name: 'ofgem' });

export const LEVELS_PAGE_URL =
  'https://www.ofgem.gov.uk/energy-regulation/domestic-and-non-domestic/energy-pricing-rules/energy-price-cap/energy-price-cap-default-tariff-levels';
const SHEET_NAME = '1a Default tariff cap';
const ALLOWED_HOST = 'www.ofgem.gov.uk';
const MAX_WORKBOOK_BYTES = 30 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 60_000;

// Ofgem's typical domestic consumption values (TDCV, kWh a year), in force
// since the July 2026 cap period.
export const TYPICAL_KWH = { elec_single: 2500, elec_multi: 3400, gas: 9500 };

// Sheet layout: first column of each pair is the nil level, the second the
// benchmark level.
const COLUMNS = {
  elec_single: { nil: 'C', benchmark: 'D' },
  elec_multi: { nil: 'E', benchmark: 'F' },
  gas: { nil: 'G', benchmark: 'H' },
};

const SECTIONS = {
  'Other Payment Method': 'other',
  'Standard Credit': 'standard_credit',
  PPM: 'prepayment',
};

export const PAYMENT_METHODS = Object.values(SECTIONS);

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const DAYS_PER_YEAR = 365;

export function slugify(label) {
  return String(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const round = (value, digits) => Number(value.toFixed(digits));

/**
 * Find the workbook link in the "default tariff levels" page: the newest
 * "default-tariff-cap-level" file (folders are named YYYY-MM).
 * @returns {string} absolute https URL on ofgem.gov.uk
 */
export function findWorkbookUrl(html) {
  const links = [...html.matchAll(/href="([^"]*default-tariff-cap-level[^"]*\.xlsx)"/gi)].map(
    (m) => new URL(m[1].replace(/&amp;/g, '&'), LEVELS_PAGE_URL),
  );
  const trusted = links.filter((url) => url.protocol === 'https:' && url.hostname === ALLOWED_HOST);
  if (trusted.length === 0) {
    throw new Error('The Ofgem page no longer links the price cap workbook');
  }
  const folder = (url) => url.pathname.match(/(\d{4}-\d{2})/)?.[1] ?? '';
  trusted.sort((a, b) => folder(b).localeCompare(folder(a)));
  return trusted[0].href;
}

/**
 * "January 2027 - March 2027" -> { start: '2027-01-01', end: '2027-03-31' }.
 * Null when the label does not read like that.
 */
export function parsePeriod(label) {
  const match = String(label).match(/([a-z]+)\s+(\d{4})\s*[-–—]\s*([a-z]+)\s+(\d{4})/i);
  if (!match) {
    return null;
  }
  const startMonth = MONTHS.indexOf(match[1].toLowerCase());
  const endMonth = MONTHS.indexOf(match[3].toLowerCase());
  if (startMonth < 0 || endMonth < 0) {
    return null;
  }
  const pad = (n) => String(n).padStart(2, '0');
  const lastDay = new Date(Date.UTC(Number(match[4]), endMonth + 1, 0)).getUTCDate();
  return {
    start: `${match[2]}-${pad(startMonth + 1)}-01`,
    end: `${match[4]}-${pad(endMonth + 1)}-${pad(lastDay)}`,
  };
}

/**
 * Read the levels out of the cells of the "1a Default tariff cap" tab.
 * @param {Map<string, string | number>} cells
 */
export function parseCapSheet(cells) {
  const period = String(cells.get('C6') ?? '').trim();
  if (!period) {
    throw new Error('Unexpected Ofgem workbook: no cap period');
  }
  const dates = parsePeriod(period);
  const tariffs = {};
  let section = null;
  let exVat = null;
  for (let row = 1; row <= 120; row += 1) {
    const label = String(cells.get(`B${row}`) ?? '').trim();
    if (SECTIONS[label]) {
      section = SECTIONS[label];
      tariffs[section] = { regions: {}, vat: { elec_single: 1, elec_multi: 1, gas: 1 } };
      exVat = null;
      continue;
    }
    if (!section || !label || typeof cells.get(`C${row}`) !== 'number') {
      continue;
    }
    const levels = {};
    for (const [kind, columns] of Object.entries(COLUMNS)) {
      levels[kind] = {
        nil: cells.get(`${columns.nil}${row}`),
        benchmark: cells.get(`${columns.benchmark}${row}`),
      };
    }
    if (label === 'GB average, inc VAT' && exVat) {
      for (const kind of Object.keys(COLUMNS)) {
        tariffs[section].vat[kind] = levels[kind].nil / exVat[kind].nil;
      }
    } else {
      tariffs[section].regions[slugify(label)] = { label, levels };
      if (label === 'GB average') {
        exVat = levels;
      }
    }
  }
  if (Object.keys(tariffs).length !== PAYMENT_METHODS.length) {
    throw new Error('Unexpected Ofgem workbook: payment method tables not found');
  }
  return { period, periodStart: dates?.start ?? null, periodEnd: dates?.end ?? null, tariffs };
}

function fuelRates(level, vat, typicalKwh) {
  const nil = level.nil * vat;
  const benchmark = level.benchmark * vat;
  return {
    unitRate: round((benchmark - nil) / typicalKwh, 4), // pounds per kWh
    standingCharge: round(nil / DAYS_PER_YEAR, 4), // pounds per day
    annualBill: round(benchmark, 2), // pounds, typical household
  };
}

/**
 * The rates of one region, payment method and electricity meter.
 * @param {ReturnType<typeof parseCapSheet>} snapshot
 * @param {{ region: string, payment_method: string, electricity_meter: string }} choice
 */
export function resolveRates(snapshot, { region, payment_method: payment, electricity_meter }) {
  const tariff = snapshot.tariffs[payment] ?? snapshot.tariffs.other;
  const entry = tariff.regions[region] ?? tariff.regions.gb_average;
  if (!entry) {
    throw new Error(`Unknown region "${region}"`);
  }
  const meter = electricity_meter === 'multi' ? 'elec_multi' : 'elec_single';
  return {
    period: snapshot.period,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    region: entry.label,
    electricity: fuelRates(entry.levels[meter], tariff.vat[meter], TYPICAL_KWH[meter]),
    gas: fuelRates(entry.levels.gas, tariff.vat.gas, TYPICAL_KWH.gas),
  };
}

/** Download and read the current workbook. */
export async function fetchSnapshot(fetchImpl = fetch) {
  const options = { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) };
  const page = await fetchImpl(LEVELS_PAGE_URL, options);
  if (!page.ok) {
    throw new Error(`Ofgem page HTTP ${page.status}`);
  }
  const url = findWorkbookUrl(await page.text());
  logger.info(`Downloading the price cap workbook: ${url}`);
  const file = await fetchImpl(url, options);
  if (!file.ok) {
    throw new Error(`Ofgem workbook HTTP ${file.status}`);
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_WORKBOOK_BYTES) {
    throw new Error('The Ofgem workbook is larger than expected');
  }
  return parseCapSheet(readSheet(buffer, SHEET_NAME));
}

/**
 * A cached source: the cap changes once a quarter, so the 5 MB workbook is
 * downloaded at most once per `ttlMs` (a failure keeps serving the last good
 * snapshot when there is one).
 */
export function createCapSource({ fetchImpl = fetch, ttlMs = 6 * 3600_000 } = {}) {
  let cached = null;
  let fetchedAt = 0;
  let inflight = null;
  return {
    /** The last snapshot, or null before the first successful read. */
    peek: () => cached,
    async get({ force = false } = {}) {
      if (cached && !force && Date.now() - fetchedAt < ttlMs) {
        return cached;
      }
      inflight ??= fetchSnapshot(fetchImpl)
        .then((snapshot) => {
          cached = snapshot;
          fetchedAt = Date.now();
          return snapshot;
        })
        .finally(() => {
          inflight = null;
        });
      try {
        return await inflight;
      } catch (err) {
        if (cached && !force) {
          logger.warn(`Ofgem refresh failed, keeping the last values: ${err.message}`);
          return cached;
        }
        throw err;
      }
    },
  };
}
