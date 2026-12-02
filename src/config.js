// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the `config_schema` of
// `gladys-assistant-integration.json`. Defaults MUST stay consistent with the
// `default` values declared there (test/manifest.test.js checks it).
// -----------------------------------------------------------------------------

import { PAYMENT_METHODS } from './ofgem.js';

// Ofgem's 14 charge restriction regions (the sheet's own labels, slugified),
// plus the GB average.
export const REGIONS = [
  'gb_average',
  'north_west',
  'northern',
  'yorkshire',
  'northern_scotland',
  'southern',
  'southern_scotland',
  'n_wales_and_mersey',
  'london',
  'south_east',
  'eastern',
  'east_midlands',
  'midlands',
  'southern_western',
  'south_wales',
];

export const ELECTRICITY_METERS = ['single', 'multi'];

export const DEFAULT_CONFIG = {
  region: 'gb_average',
  // Direct Debit and other payment methods share Ofgem's "other" table.
  payment_method: 'other',
  electricity_meter: 'single',
};

const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/**
 * Merge the user config with the defaults, dropping unknown choices.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    region: oneOf(raw.region, REGIONS, DEFAULT_CONFIG.region),
    payment_method: oneOf(raw.payment_method, PAYMENT_METHODS, DEFAULT_CONFIG.payment_method),
    electricity_meter: oneOf(
      raw.electricity_meter,
      ELECTRICITY_METERS,
      DEFAULT_CONFIG.electricity_meter,
    ),
  };
}
