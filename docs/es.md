# UK Energy Price Cap (Ofgem)

Muestra en Gladys el límite de precios de la energía de Ofgem para tu región: tarifas por kWh y cuotas diarias de electricidad y gas, para el periodo trimestral en curso. Se aplica a las tarifas estándar variables de Gran Bretaña (Inglaterra, Escocia y Gales).

## Instalación

1. En Gladys, abre **Integraciones** y luego la tienda de integraciones externas.
2. Busca **UK Energy Price Cap (Ofgem)** y haz clic en **Instalar**.
3. Espera a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abre la pestaña **Configuración** y elige:

- **Región**: tu región tarifaria de Ofgem (figura en tu factura) o la media de GB.
- **Forma de pago**: domiciliación / otro, crédito estándar o contador de prepago.
- **Contador eléctrico**: tarifa única o multitarifa (por ejemplo Economy 7).

No hace falta cuenta ni clave de API. Guarda y usa **Comprobar los datos de Ofgem** para probar la conexión. Cambiar la configuración cambia los valores publicados, no el dispositivo.

## Uso

Abre la pestaña **Descubrimiento** y añade el dispositivo **Ofgem price cap**. Tiene seis sensores de solo lectura, en libras (£): tarifa por kWh de electricidad y gas (£/kWh), cuota (£/día) y factura anual típica (£). Los valores incluyen el IVA y se guardan en el historial.

Ofgem publica el límite en una hoja de cálculo, una vez por trimestre. La integración la descarga como máximo cada seis horas.

Las tarifas se calculan a partir de los niveles de Ofgem (límite con consumo nulo para la cuota, límite con consumo típico para el precio del kWh, con 2.500 kWh de electricidad en tarifa única, 3.400 kWh en multitarifa y 9.500 kWh de gas). Pueden diferir ligeramente de las cifras nacionales que cita Ofgem.

## Escenas y paneles

- **Disparador «Límite de precios modificado»**: se activa cuando el límite de Ofgem pasa a un nuevo periodo trimestral. Filtro por forma de pago. Variables: `period`, `period_start`, `region`, `electricity_unit_rate`, `electricity_standing_charge`, `gas_unit_rate`, `gas_standing_charge`.
- **Acción «Actualizar el límite de precios»**: lee los datos de Ofgem ahora y devuelve el periodo, la región y las cuatro tarifas, utilizables por las siguientes acciones de la escena.
- **Widget «Límite de precios de energía»**: tarifas y cuotas de electricidad y gas, periodo del límite, región y forma de pago, con un botón para actualizar.

## Solución de problemas

- _Datos de Ofgem no disponibles_: no se pudo leer el sitio de Ofgem o el archivo. La integración reintenta sola y conserva los últimos valores.
- No aparece nada tras añadir el dispositivo: espera un minuto a la primera lectura o usa **Comprobar los datos de Ofgem**.
