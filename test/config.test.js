import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps valid user choices', () => {
  const config = normalizeConfig({
    region: 'london',
    payment_method: 'prepayment',
    electricity_meter: 'multi',
  });
  assert.equal(config.region, 'london');
  assert.equal(config.payment_method, 'prepayment');
  assert.equal(config.electricity_meter, 'multi');
});

test('normalizeConfig falls back to the default for an unknown choice', () => {
  const config = normalizeConfig({ region: 'atlantis', payment_method: 'barter' });
  assert.equal(config.region, DEFAULT_CONFIG.region);
  assert.equal(config.payment_method, DEFAULT_CONFIG.payment_method);
});
