// -----------------------------------------------------------------------------
// Scene actions, declared in the manifest `scene_actions` and registered by
// index.js with `gladys.onSceneAction(key, ...)`. Scene TRIGGERS are fired by
// the device (see src/devices/priceCap.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { refreshPriceCap } from './devices/priceCap.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Download the Ofgem data now and return the rates for the following
  // actions of the scene (pounds). It fires no scene event: the new-period
  // trigger is the poll's alone.
  async refresh_price_cap(gladys, { config }) {
    logger.info('Scene action refresh_price_cap');
    const rates = await refreshPriceCap(gladys, config, { force: true });
    return {
      period: rates.period,
      region: rates.region,
      electricity_unit_rate: rates.electricity.unitRate,
      electricity_standing_charge: rates.electricity.standingCharge,
      gas_unit_rate: rates.gas.unitRate,
      gas_standing_charge: rates.gas.standingCharge,
    };
  },
};
