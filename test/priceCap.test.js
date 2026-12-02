import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { buildDiscoveredDevices, DEVICE_BLUEPRINTS } from '../src/devices/index.js';
import {
  PRICE_CAP_CHANGED_TRIGGER,
  configureDependencies,
  priceCap,
  refreshPriceCap,
} from '../src/devices/priceCap.js';
import { createCapSource } from '../src/ofgem.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { PRICE_CAP_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { createFakeFetch } from './helpers/workbook.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ region: 'london' });
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

// In-memory state store and a fake Ofgem: no disk, no network.
function setup({ period, state = {} } = {}) {
  const { fetchImpl, calls } = createFakeFetch({ period });
  let saved = state;
  configureDependencies({
    capSource: createCapSource({ fetchImpl }),
    store: { read: async () => saved, write: async (next) => void (saved = next) },
  });
  return { calls, saved: () => saved };
}

test('Gladys accepts the discovery payload and every feature is complete', async () => {
  const gladys = createFakeGladys();
  const devices = buildDiscoveredDevices(gladys, config);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
  for (const feature of devices.flatMap((device) => device.features)) {
    assert.ok(feature.name.length > 0);
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
    assert.ok(feature.min <= feature.max);
    assert.equal(feature.read_only, true);
    assert.equal(typeof feature.has_feedback, 'boolean');
  }
});

test('the device is polled once a minute and polling publishes every feature', async () => {
  setup();
  const gladys = createFakeGladys();
  const device = priceCap.buildDevice(gladys, config);
  assert.equal(device.should_poll, true);
  await priceCap.onPoll(gladys, config);
  const published = new Map(gladys.fake.states.map((s) => [s.device_feature_external_id, s.state]));
  assert.equal(published.size, device.features.length);
  for (const feature of device.features) {
    assert.ok(published.has(feature.external_id), `${feature.name} is published`);
  }
  assert.equal(published.get(device.features[0].external_id), 0.3308);
});

test('the first poll records the period and fires nothing', async () => {
  const { saved } = setup();
  const gladys = createFakeGladys();
  await priceCap.onPoll(gladys, config);
  assert.equal(gladys.fake.sceneEvents.length, 0);
  assert.equal(saved().period, 'January 2027 - March 2027');
});

test('a new cap period fires price_cap_changed once, with declared data only', async () => {
  const { saved } = setup({ state: { period: 'October 2026 - December 2026' } });
  const gladys = createFakeGladys();
  await priceCap.onPoll(gladys, config);
  await priceCap.onPoll(gladys, config);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'once per transition');
  const [{ key, data }] = gladys.fake.sceneEvents;
  assert.equal(key, PRICE_CAP_CHANGED_TRIGGER);
  assert.equal(data.region, 'London');
  assert.equal(data.period, 'January 2027 - March 2027');
  assert.equal(saved().period, 'January 2027 - March 2027');
  const trigger = manifest.scene_triggers.find((t) => t.key === key);
  const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
  for (const [name, value] of Object.entries(data)) {
    assert.ok(declared.includes(name), `data.${name} is not declared, the core would drop it`);
    assert.ok(value === null || typeof value !== 'object');
  }
  const filter = trigger.fields.find((field) => field.key === 'payment_method');
  assert.ok(filter.options.some((option) => option.value === data.payment_method));
});

test('an unchanged period fires nothing', async () => {
  setup({ state: { period: 'January 2027 - March 2027' } });
  const gladys = createFakeGladys();
  await priceCap.onPoll(gladys, config);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('a refresh outside the poll never fires an event', async () => {
  setup({ state: { period: 'October 2026 - December 2026' } });
  const gladys = createFakeGladys();
  await refreshPriceCap(gladys, config, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('the check_ofgem action answers in four languages', async () => {
  setup();
  const message = await priceCap.actions.check_ofgem(createFakeGladys(), { config });
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.match(message[lang], /January 2027/);
  }
});

test('refresh_price_cap returns the declared outputs', async () => {
  setup();
  const outputs = await SCENE_ACTIONS.refresh_price_cap(createFakeGladys(), { config });
  const declared = keysOf(
    manifest.scene_actions.find((a) => a.key === 'refresh_price_cap').outputs,
  );
  assert.deepEqual(Object.keys(outputs).sort(), [...declared].sort());
  assert.equal(outputs.electricity_unit_rate, 0.3308);
  for (const value of Object.values(outputs)) {
    assert.ok(['string', 'number'].includes(typeof value));
  }
});

test('refresh_price_cap fails when Ofgem is unreachable, so the scene logs it', async () => {
  configureDependencies({
    capSource: createCapSource({ fetchImpl: createFakeFetch({ failing: true }).fetchImpl }),
  });
  await assert.rejects(SCENE_ACTIONS.refresh_price_cap(createFakeGladys(), { config }), /HTTP 503/);
});

const widget = WIDGETS[PRICE_CAP_WIDGET];
const getContent = (gladys, cfg = config) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', config: cfg });

test('the widget content is valid before and after the first read', async () => {
  setup();
  const gladys = createFakeGladys();
  const before = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(before), []);
  assert.equal(before.components.find((c) => c.type === 'status').items[0].color, 'warning');
  await refreshPriceCap(gladys, config);
  const after = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(after), []);
  const status = after.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value, 'January 2027 - March 2027');
});

test('the live tiles reference features the integration publishes', async () => {
  setup();
  const gladys = createFakeGladys();
  const ids = new Set(
    buildDiscoveredDevices(gladys, config).flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = (await getContent(gladys)).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(ids.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the refresh button reads Ofgem again and answers a short toast', async () => {
  const { calls } = setup();
  const gladys = createFakeGladys();
  const button = (await getContent(gladys)).components.find((c) => c.type === 'button');
  const toast = await widget.action(gladys, {
    actionKey: button.action.key,
    params: button.action.params ?? {},
    settings: {},
    config,
  });
  assert.equal(calls.workbook, 1);
  assert.ok(toast.en.length <= 200);
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
