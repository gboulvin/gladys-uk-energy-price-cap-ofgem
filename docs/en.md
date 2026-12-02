# UK Energy Price Cap (Ofgem)

Shows the Ofgem energy price cap for your region in Gladys: electricity and gas unit rates and daily standing charges, for the current quarterly cap period. It applies to standard variable tariffs in Great Britain (England, Scotland and Wales).

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **UK Energy Price Cap (Ofgem)** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and choose:

- **Region**: your Ofgem charge restriction region (it is on your bill), or the GB average.
- **Payment method**: Direct Debit / other, standard credit, or prepayment meter.
- **Electricity meter**: single rate, or multi-rate (for example Economy 7).

No account and no API key are needed. Save, then use **Check the Ofgem data** to test the connection. Changing the configuration changes the published values, not the device.

## Usage

Open the **Discovery** tab and add the **Ofgem price cap** device. It has six read-only sensors, in pounds (£): electricity and gas unit rate (£/kWh), standing charge (£/day) and the typical annual bill (£). Values include VAT and are kept in history.

Ofgem publishes the cap as a spreadsheet, once a quarter. The integration downloads it at most every six hours.

Rates are computed from Ofgem's own levels (cap at nil consumption for the standing charge, cap at typical consumption for the unit rate, with 2,500 kWh of electricity on a single-rate meter, 3,400 kWh multi-rate and 9,500 kWh of gas). They can differ slightly from the national headline figures Ofgem quotes.

## Scenes and dashboards

- **Trigger "Price cap changed"**: fires when Ofgem's cap moves to a new quarterly period. Filter by payment method. Variables: `period`, `period_start`, `region`, `electricity_unit_rate`, `electricity_standing_charge`, `gas_unit_rate`, `gas_standing_charge`.
- **Action "Refresh the price cap"**: reads Ofgem's data now and returns the period, region and the four rates, usable by the next actions of the scene.
- **Widget "Energy price cap"**: electricity and gas unit rates and standing charges, the cap period, region and payment method, and a refresh button.

## Troubleshooting

- _Ofgem data unavailable_: the Ofgem website or the file could not be read. The integration retries on its own and keeps the last values.
- Nothing shows after adding the device: wait a minute for the first poll, or use **Check the Ofgem data**.
