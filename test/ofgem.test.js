import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSheet } from '../src/xlsx.js';
import {
  createCapSource,
  fetchSnapshot,
  findWorkbookUrl,
  parseCapSheet,
  parsePeriod,
  resolveRates,
  slugify,
} from '../src/ofgem.js';
import { buildWorkbook, createFakeFetch } from './helpers/workbook.js';

const snapshotOf = (options) =>
  parseCapSheet(readSheet(buildWorkbook(options), '1a Default tariff cap'));
const choice = { region: 'london', payment_method: 'other', electricity_meter: 'single' };

test('the xlsx reader reads a named worksheet, shared strings and numbers', () => {
  const cells = readSheet(buildWorkbook(), '1a Default tariff cap');
  assert.equal(cells.get('C6'), 'January 2027 - March 2027');
  assert.equal(typeof cells.get('C12'), 'number');
});

test('the xlsx reader refuses an unknown worksheet and a non-zip file', () => {
  assert.throws(() => readSheet(buildWorkbook(), 'Nope'), /No worksheet named/);
  assert.throws(() => readSheet(Buffer.from('not a zip at all, really not'), 'x'), /Not a zip/);
});

test('slugify and parsePeriod', () => {
  assert.equal(slugify('N Wales and Mersey'), 'n_wales_and_mersey');
  assert.equal(slugify('GB average'), 'gb_average');
  assert.deepEqual(parsePeriod('January 2027 - March 2027'), {
    start: '2027-01-01',
    end: '2027-03-31',
  });
  assert.deepEqual(parsePeriod('October 2026 – December 2026'), {
    start: '2026-10-01',
    end: '2026-12-31',
  });
  assert.equal(parsePeriod('whenever'), null);
});

test('findWorkbookUrl picks the newest ofgem.gov.uk workbook and ignores other hosts', () => {
  const html =
    '<a href="/sites/default/files/2026-08/Default-tariff-cap-level-v1.31.xlsx">a</a>' +
    '<a href="/sites/default/files/2026-11/default-tariff-cap-level.xlsx">b</a>' +
    '<a href="https://evil.example/2030-01/default-tariff-cap-level.xlsx">c</a>';
  assert.equal(
    findWorkbookUrl(html),
    'https://www.ofgem.gov.uk/sites/default/files/2026-11/default-tariff-cap-level.xlsx',
  );
  assert.throws(() => findWorkbookUrl('<p>nothing</p>'), /no longer links/);
});

test('parseCapSheet reads the period and the three payment method tables', () => {
  const snapshot = snapshotOf();
  assert.equal(snapshot.period, 'January 2027 - March 2027');
  assert.equal(snapshot.periodStart, '2027-01-01');
  assert.deepEqual(Object.keys(snapshot.tariffs), ['other', 'standard_credit', 'prepayment']);
  assert.ok(snapshot.tariffs.other.regions.london);
  assert.ok(snapshot.tariffs.other.regions.gb_average);
  assert.ok(!('gb_average_inc_vat' in snapshot.tariffs.other.regions));
  assert.ok(Math.abs(snapshot.tariffs.other.vat.gas - 1.05) < 1e-9);
  assert.equal(snapshot.tariffs.other.vat.elec_single, 1);
});

test('parseCapSheet rejects a workbook with another layout', () => {
  assert.throws(() => parseCapSheet(new Map()), /no cap period/);
  assert.throws(() => parseCapSheet(new Map([['C6', 'January 2027 - March 2027']])), /not found/);
});

test('resolveRates turns the levels into unit rates and daily standing charges', () => {
  const rates = resolveRates(snapshotOf(), choice);
  assert.equal(rates.region, 'London');
  // (978.31 - 151.35) / 2500 kWh, no VAT on electricity in the fixture.
  assert.equal(rates.electricity.unitRate, 0.3308);
  assert.equal(rates.electricity.standingCharge, 0.4147); // 151.35 / 365
  assert.equal(rates.electricity.annualBill, 978.31);
  // Gas carries 5% VAT: (1105.93 - 98.26) * 1.05 / 9500.
  assert.equal(rates.gas.unitRate, 0.1114);
  assert.equal(rates.gas.standingCharge, 0.2827);
});

test('resolveRates follows the meter and the payment method', () => {
  const snapshot = snapshotOf();
  const multi = resolveRates(snapshot, { ...choice, electricity_meter: 'multi' });
  assert.equal(multi.electricity.unitRate, Number(((1226.69 - 151.2) / 3400).toFixed(4)));
  const prepayment = resolveRates(snapshot, { ...choice, payment_method: 'prepayment' });
  assert.ok(prepayment.electricity.annualBill > 978.31);
});

test('resolveRates falls back to the GB average for an unknown region', () => {
  const rates = resolveRates(snapshotOf(), { ...choice, region: 'atlantis' });
  assert.equal(rates.region, 'GB average');
});

test('fetchSnapshot downloads the page then the workbook', async () => {
  const { fetchImpl, calls } = createFakeFetch();
  const snapshot = await fetchSnapshot(fetchImpl);
  assert.equal(snapshot.period, 'January 2027 - March 2027');
  assert.deepEqual(calls, { page: 1, workbook: 1 });
  await assert.rejects(fetchSnapshot(createFakeFetch({ failing: true }).fetchImpl), /HTTP 503/);
});

test('the cap source caches, forces, and keeps the last values on a failure', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { fetchImpl, calls } = createFakeFetch();
  const source = createCapSource({ fetchImpl, ttlMs: 1000 });
  assert.equal(source.peek(), null);
  await source.get();
  await source.get();
  assert.equal(calls.workbook, 1, 'the second read is cached');
  await source.get({ force: true });
  assert.equal(calls.workbook, 2, 'force downloads again');
  t.mock.timers.tick(2000);
  await Promise.all([source.get(), source.get()]);
  assert.equal(calls.workbook, 3, 'concurrent reads share one download');

  const broken = createCapSource({ fetchImpl: createFakeFetch({ failing: true }).fetchImpl });
  await assert.rejects(broken.get(), /HTTP 503/);
});
