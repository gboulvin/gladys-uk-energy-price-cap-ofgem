// -----------------------------------------------------------------------------
// Dashboard widget: the Ofgem cap at a glance. Live tiles follow the published
// device states; the status rows (cap period, region, payment method) are
// computed here and served from the core cache until the TTL or a nudge.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, currentRates, featureExternalId, refreshPriceCap } from './devices/priceCap.js';

const logger = createLogger({ name: 'widgets' });

export const PRICE_CAP_WIDGET = 'price_cap';
const REFRESH_ACTION = 'refresh';

const PAYMENT_LABELS = {
  other: {
    en: 'Direct Debit / other',
    fr: 'Prélèvement / autre',
    de: 'Lastschrift / andere',
    es: 'Domiciliación / otro',
  },
  standard_credit: {
    en: 'Standard credit',
    fr: 'Paiement à réception',
    de: 'Standard-Kredit',
    es: 'Crédito estándar',
  },
  prepayment: {
    en: 'Prepayment meter',
    fr: 'Compteur à prépaiement',
    de: 'Prepaid-Zähler',
    es: 'Contador de prepago',
  },
};

const tile = (gladys, key, label, icon) => ({
  type: 'value',
  label,
  icon,
  device_feature: featureExternalId(gladys, key),
});

export const WIDGETS = {
  [PRICE_CAP_WIDGET]: {
    async get(gladys, { config }) {
      logger.debug(`onWidgetGet <- ${PRICE_CAP_WIDGET}`);
      const rates = currentRates(config);
      const status = rates
        ? [
            {
              label: {
                en: 'Cap period',
                fr: 'Période du plafond',
                de: 'Deckelzeitraum',
                es: 'Periodo del límite',
              },
              icon: 'calendar',
              value: rates.period,
              color: WIDGET_COLORS.NEUTRAL,
            },
            {
              label: { en: 'Region', fr: 'Région', de: 'Region', es: 'Región' },
              icon: 'map-pin',
              value: rates.region,
              color: WIDGET_COLORS.NEUTRAL,
            },
            {
              label: { en: 'Payment', fr: 'Paiement', de: 'Zahlung', es: 'Pago' },
              icon: 'credit-card',
              value: PAYMENT_LABELS[config.payment_method],
              color: WIDGET_COLORS.NEUTRAL,
            },
          ]
        : [
            {
              label: {
                en: 'Ofgem data',
                fr: 'Données Ofgem',
                de: 'Ofgem-Daten',
                es: 'Datos de Ofgem',
              },
              icon: 'cloud-off',
              value: {
                en: 'Not loaded yet',
                fr: 'Pas encore chargées',
                de: 'Noch nicht geladen',
                es: 'Aún sin cargar',
              },
              color: WIDGET_COLORS.WARNING,
            },
          ];
      return {
        // The status rows only change with a new cap period or the config.
        ttl_seconds: 600,
        components: [
          tile(
            gladys,
            FEATURE.ELECTRICITY_UNIT_RATE,
            {
              en: 'Electricity £/kWh',
              fr: 'Électricité £/kWh',
              de: 'Strom £/kWh',
              es: 'Electricidad £/kWh',
            },
            'zap',
          ),
          tile(
            gladys,
            FEATURE.ELECTRICITY_STANDING_CHARGE,
            { en: 'Elec. £/day', fr: 'Élec. £/jour', de: 'Strom £/Tag', es: 'Elec. £/día' },
            'zap',
          ),
          tile(
            gladys,
            FEATURE.GAS_UNIT_RATE,
            { en: 'Gas £/kWh', fr: 'Gaz £/kWh', de: 'Gas £/kWh', es: 'Gas £/kWh' },
            'flame',
          ),
          tile(
            gladys,
            FEATURE.GAS_STANDING_CHARGE,
            { en: 'Gas £/day', fr: 'Gaz £/jour', de: 'Gas £/Tag', es: 'Gas £/día' },
            'flame',
          ),
          { type: 'status', items: status },
          {
            type: 'button',
            label: {
              en: 'Refresh from Ofgem',
              fr: 'Actualiser depuis Ofgem',
              de: 'Von Ofgem aktualisieren',
              es: 'Actualizar desde Ofgem',
            },
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: REFRESH_ACTION },
          },
        ],
      };
    },

    async action(gladys, { actionKey, config }) {
      logger.info(`onWidgetAction <- ${PRICE_CAP_WIDGET}.${actionKey}`);
      if (actionKey === REFRESH_ACTION) {
        const rates = await refreshPriceCap(gladys, config, { force: true });
        return {
          en: `Updated: ${rates.period}.`,
          fr: `Mis à jour : ${rates.period}.`,
          de: `Aktualisiert: ${rates.period}.`,
          es: `Actualizado: ${rates.period}.`,
        };
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
