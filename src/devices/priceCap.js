// -----------------------------------------------------------------------------
// Device type: PRICE CAP
// One read-only sensor device holding the Ofgem cap for the region, payment
// method and electricity meter chosen in the configuration. The values follow
// the configuration, the device itself never changes (its external id is
// forever).
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createCapSource, resolveRates } from '../ofgem.js';
import { createStateStore } from '../state.js';

const DEVICE_TYPE = 'price-cap';
const PLATFORM_DEVICE_ID = 'ofgem-default-tariff-cap';

export const PRICE_CAP_CHANGED_TRIGGER = 'price_cap_changed';

const logger = createLogger({ name: DEVICE_TYPE });

// Feature keys, kept in one place so discovery and publication agree.
export const FEATURE = {
  ELECTRICITY_UNIT_RATE: 'electricity-unit-rate',
  ELECTRICITY_STANDING_CHARGE: 'electricity-standing-charge',
  ELECTRICITY_ANNUAL_BILL: 'electricity-annual-bill',
  GAS_UNIT_RATE: 'gas-unit-rate',
  GAS_STANDING_CHARGE: 'gas-standing-charge',
  GAS_ANNUAL_BILL: 'gas-annual-bill',
};

// name, where to read it in the resolved rates, and its range (pounds).
const FEATURES = [
  {
    key: FEATURE.ELECTRICITY_UNIT_RATE,
    name: 'Electricity unit rate (£/kWh)',
    fuel: 'electricity',
    field: 'unitRate',
    max: 5,
  },
  {
    key: FEATURE.ELECTRICITY_STANDING_CHARGE,
    name: 'Electricity standing charge (£/day)',
    fuel: 'electricity',
    field: 'standingCharge',
    max: 5,
  },
  {
    key: FEATURE.ELECTRICITY_ANNUAL_BILL,
    name: 'Electricity typical annual bill (£)',
    fuel: 'electricity',
    field: 'annualBill',
    max: 10000,
  },
  {
    key: FEATURE.GAS_UNIT_RATE,
    name: 'Gas unit rate (£/kWh)',
    fuel: 'gas',
    field: 'unitRate',
    max: 5,
  },
  {
    key: FEATURE.GAS_STANDING_CHARGE,
    name: 'Gas standing charge (£/day)',
    fuel: 'gas',
    field: 'standingCharge',
    max: 5,
  },
  {
    key: FEATURE.GAS_ANNUAL_BILL,
    name: 'Gas typical annual bill (£)',
    fuel: 'gas',
    field: 'annualBill',
    max: 10000,
  },
];

let source = createCapSource();
let stateStore = createStateStore();

/** Swap the data source and the state store (tests: no network, no disk). */
export function configureDependencies({ capSource, store } = {}) {
  source = capSource ?? source;
  stateStore = store ?? stateStore;
}

/** The last downloaded snapshot, null before the first read. */
export const peekSnapshot = () => source.peek();

const ids = (gladys) => gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);

export function featureExternalId(gladys, key) {
  return ids(gladys).feature(key);
}

/** The rates the configuration selects, null before the first read. */
export function currentRates(config) {
  const snapshot = source.peek();
  return snapshot ? resolveRates(snapshot, config) : null;
}

// Fire the trigger when the cap period differs from the one stored: the first
// run only records it (nothing "changed" yet).
async function detectChange(gladys, rates, config) {
  const state = await stateStore.read();
  if (state.period === rates.period) {
    return false;
  }
  await stateStore.write({ ...state, period: rates.period }).catch((err) => {
    logger.error('Could not save the state', err);
  });
  if (state.period === undefined) {
    return false;
  }
  await gladys.publishSceneEvent(PRICE_CAP_CHANGED_TRIGGER, {
    region: rates.region,
    payment_method: config.payment_method,
    period: rates.period,
    period_start: rates.periodStart,
    electricity_unit_rate: rates.electricity.unitRate,
    electricity_standing_charge: rates.electricity.standingCharge,
    gas_unit_rate: rates.gas.unitRate,
    gas_standing_charge: rates.gas.standingCharge,
  });
  return true;
}

/**
 * Read the Ofgem data (cached unless `force`) and publish the states. With
 * `notify`, also fire the trigger on a new cap period: only the poll does, so
 * a scene action never fires an event (the scene bound to it would loop).
 * @returns the resolved rates
 */
export async function refreshPriceCap(gladys, config, { force = false, notify = false } = {}) {
  const snapshot = await source.get({ force });
  const rates = resolveRates(snapshot, config);
  await gladys.publishStates(
    FEATURES.map((feature) => ({
      device_feature_external_id: featureExternalId(gladys, feature.key),
      state: rates[feature.fuel][feature.field],
    })),
  );
  if (notify) {
    await detectChange(gladys, rates, config).catch((err) => {
      logger.error('Price cap change detection failed', err);
    });
  }
  return rates;
}

export const priceCap = {
  key: DEVICE_TYPE,
  sceneTriggers: [PRICE_CAP_CHANGED_TRIGGER],

  deviceExternalId(gladys) {
    return ids(gladys).device;
  },

  buildDevice(gladys) {
    return {
      name: 'Ofgem price cap',
      external_id: ids(gladys).device,
      // Polled once a minute by Gladys; the workbook itself is cached for
      // hours (see createCapSource), so a poll is nearly always free.
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: FEATURES.map((feature) => ({
        name: feature.name,
        external_id: featureExternalId(gladys, feature.key),
        category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
        type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
        unit: DEVICE_FEATURE_UNITS.POUND_STERLING,
        min: 0,
        max: feature.max,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      })),
    };
  },

  async onPoll(gladys, config) {
    const rates = await refreshPriceCap(gladys, config, { notify: true });
    logger.debug(`Published the ${rates.period} cap for ${rates.region}`);
  },

  // Manifest action: the "Check Ofgem data" button of the Configuration screen.
  actions: {
    async check_ofgem(gladys, { config }) {
      const rates = await refreshPriceCap(gladys, config, { force: true });
      const p = (pounds) => (pounds * 100).toFixed(2);
      return {
        en: `Ofgem data OK: ${rates.period}, ${rates.region}: electricity ${p(rates.electricity.unitRate)}p/kWh, gas ${p(rates.gas.unitRate)}p/kWh.`,
        fr: `Données Ofgem OK : ${rates.period}, ${rates.region} : électricité ${p(rates.electricity.unitRate)} p/kWh, gaz ${p(rates.gas.unitRate)} p/kWh.`,
        de: `Ofgem-Daten OK: ${rates.period}, ${rates.region}: Strom ${p(rates.electricity.unitRate)} p/kWh, Gas ${p(rates.gas.unitRate)} p/kWh.`,
        es: `Datos de Ofgem OK: ${rates.period}, ${rates.region}: electricidad ${p(rates.electricity.unitRate)} p/kWh, gas ${p(rates.gas.unitRate)} p/kWh.`,
      };
    },
  },
};
