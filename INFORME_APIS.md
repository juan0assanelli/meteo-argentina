# Informe de repositorios y API

Verificación realizada el 4 de diciembre de 2026 desde el entorno de desarrollo. Las respuestas y los límites de los servicios pueden cambiar.

## Repositorios evaluados

Los cuatro repositorios eran públicos y GitHub los marcaba como activos y sin archivar. Las fechas corresponden al último envío de cambios (`pushed_at`) observado en la API de GitHub, en UTC.

| Repositorio | Último envío | Arquitectura y licencia | Decisión |
| --- | --- | --- | --- |
| [badscrew/weather-kiosk](https://github.com/badscrew/weather-kiosk) | 2026-08-31 | Quiosco HTML, CSS y JavaScript sin servidor ni compilación. Diseño apaisado de relación fija. El README declara GPL-3.0-or-later. | Útil como antecedente de quiosco ligero. La adaptación a orientación variable, el análisis de episodios y el diseño de referencia justifican una base propia. |
| [open-meteo/open-meteo](https://github.com/open-meteo/open-meteo) | 2026-12-03 | Servidor de ingesta y pronóstico en Swift. GitHub identifica AGPL-3.0. La versión publicada observada era 1.8.0. | Consumir el servicio REST. Ejecutar su infraestructura añadiría almacenamiento, procesos y mantenimiento al hogar. |
| [bossanova808/10-foot.dash](https://github.com/bossanova808/10-foot.dash) | 2026-11-22 | Tablero de gran formato con Vite, Alpine.js, Tailwind, Open-Meteo y opciones de Kodi/Jellyfin. GitHub identifica GPL-3.0. | Útil como referencia de legibilidad a distancia. Su alcance multimedia y su configuración por URL difieren de la estación. |
| [breezy-weather/breezy-weather](https://github.com/breezy-weather/breezy-weather) | 2026-12-03 | App nativa de Android en Kotlin y Gradle con módulos de datos y numerosos proveedores. GitHub identifica LGPL-3.0 y el repositorio documenta licencias adicionales. La versión publicada observada era v6.2.2. | Modelo de organización por proveedores. Sus módulos nativos no se ejecutan en una PWA. |

La primera versión usa código propio. La elección evita importar aplicaciones enteras para adaptar su interfaz o traducir componentes nativos. [Metadatos de los repositorios en GitHub](https://docs.github.com/en/rest/repos/repos#get-a-repository).

## Open-Meteo

| Servicio | Uso | Procedencia |
| --- | --- | --- |
| [Weather Forecast](https://open-meteo.com/en/docs) | Condiciones actuales del modelo, temperatura y sensación, humedad, presión, viento, ráfagas, UV, precipitación, probabilidad y previsión diaria. | Modelos numéricos seleccionados por Open-Meteo. Los valores actuales también son estimaciones del modelo. |
| [Geocoding](https://open-meteo.com/en/docs/geocoding-api) | Buscar por nombre o código postal y recuperar coordenadas y zona horaria. | GeoNames. En una consulta en español, `Arrasate` devolvió Mondragón, 43,06441° N, 2,48977° O y `Europe/Madrid`. |
| [Air Quality](https://open-meteo.com/en/docs/air-quality-api) | Índice de calidad del aire. | Copernicus Atmosphere Monitoring Service (CAMS). La consulta europea para Arrasate devolvió un índice numérico. |

La API de acceso libre se destina a uso no comercial y carece de garantía de disponibilidad. Open-Meteo publica límites de 600 llamadas por minuto, 5.000 por hora, 10.000 por día y 300.000 por mes. Una actualización de pronóstico cada 15 minutos equivale a 96 peticiones HTTP en 24 horas. Las consultas de más de diez variables meteorológicas o más de dos semanas pueden computar fracciones adicionales. La licencia de los datos es CC BY 4.0, con atribución a Open-Meteo y, donde corresponda, GeoNames y CAMS. Las condiciones del servicio de acceso libre son independientes de la licencia de los datos y del código de esta aplicación. [Condiciones](https://open-meteo.com/en/terms) · [Precios y cómputo de consultas](https://open-meteo.com/en/pricing) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

La v0.1.0 verificó `visibility` en los bloques `current` y `hourly` de una respuesta HTTP 200 para Arrasate. La variable representa una estimación instantánea de la distancia de visión en metros. Se usa el valor actual cuando existe y, como respaldo, la estimación horaria válida más cercana a un máximo de una hora. Si faltan ambos valores, la visibilidad queda sin datos. [Definición de visibilidad](https://open-meteo.com/en/docs#hourly_parameter_definition).

### Resolución en Arrasate

| Consulta | Resultado observado |
| --- | --- |
| Selección automática, 96 muestras | 96 valores de precipitación y 900 segundos entre marcas de tiempo. |
| AROME HD 15 minutos, 96 muestras | 21 valores de precipitación válidos en el total solicitado. El resto de los valores fueron nulos en esa consulta. |
| ICON-D2 explícito | HTTP 400, sin datos para la ubicación. |
| ICON-EU y GFS global, 96 muestras | Respuestas con 96 marcas de 15 minutos. La rejilla temporal de salida por sí sola no acredita una resolución nativa del modelo. |

La prueba confirma que el punto tiene cobertura AROME de 15 minutos a corto plazo. El horizonte útil depende de la última ejecución. La respuesta automática no identifica el modelo de cada muestra ni indica cuáles se interpolaron. Open-Meteo interpola la salida horaria allí donde falta una fuente con datos nativos de 15 minutos. Por eso el gráfico identifica la previsión de 15 minutos como potencialmente interpolada y expresa las horas como estimaciones. [Previsión de 15 minutos](https://open-meteo.com/en/docs#minutely15_parameter_definition) · [Modelos de Météo-France](https://open-meteo.com/en/docs/meteofrance-api).

La marca de precipitación es el final del intervalo acumulado. Por ejemplo, 0,40 mm en los 15 minutos que terminan a las 16:15 equivalen a una intensidad media de 1,6 mm/h para ese tramo. La precipitación de un episodio es la suma de las cantidades en mm de sus intervalos. La probabilidad es una variable horaria, expresada en porcentaje, y conserva esa resolución. La precipitación total de Open-Meteo incluye lluvia, chubascos y el equivalente en agua de la nieve. [Definición de variables](https://open-meteo.com/en/docs).

Los umbrales de intensidad de lluvia siguen la clasificación de AEMET. La intensidad débil llega hasta 2 mm/h. La moderada supera 2 y llega hasta 15 mm/h. La fuerte supera 15 y llega hasta 30 mm/h. La muy fuerte supera 30 y llega hasta 60 mm/h. La torrencial supera 60 mm/h. El umbral configurable de detección de episodios se aplica a los intervalos y es independiente de esta clasificación. [Manual de términos de AEMET, pp. 20–21](https://www.aemet.es/documentos/es/conocermas/recursos_en_linea/publicaciones_y_estudios/publicaciones/Manual_de_uso_de_terminos_met_2023/Manual_de_uso_de_terminos_met_2023.pdf#page=20).

## Radar

| Fuente | Verificación y alcance |
| --- | --- |
| [RainViewer Weather Maps API](https://www.rainviewer.com/api/weather-maps-api.html) | El catálogo devolvió HTTP 200 con CORS abierto, 13 fotogramas observados separados por 10 minutos y una lista de previsión vacía. Una tesela de radar de la región respondió HTTP 200 como PNG. |
| [AEMET OpenData](https://opendata.aemet.es/dist/) | Documenta imágenes de radar nacional y regional sujetas a clave API. El visor oficial puede utilizarse de forma independiente. |
| [Euskalmet](https://opendata.euskadi.eus/api-euskalmet/?api=radar) | La API de radar exige registro y autenticación con claves pública y privada. Euskalmet ofrece también un [visor de Kapildui](https://www.euskalmet.euskadi.eus/observacion/radar-kapildui-precipitaciones/) y [widgets reutilizables con CC BY 3.0 ES](https://www.euskalmet.euskadi.eus/uso-widgets/-/euskalmet-widget-es/). |
| [MeteoGate OPERA](https://api.meteogate.eu/documentation/eu-eumetnet-weather-radar) | Fuente europea de productos de radar, volúmenes y datos compuestos. Su API proporciona datos para procesar, con condiciones según el producto, en lugar de la pirámide XYZ lista para el visor. |
| [LibreWXR](https://librewxr.net/) | API compatible con teselas de RainViewer. Su instancia pública de demostración devolvió 12 fotogramas pasados y 5 previstos con CORS abierto al consultar el catálogo. Sirve como candidata para un proveedor futuro de previsión sobre mapa. Sus capas son compuestas, con distintas fuentes según región y cobertura. |

RainViewer documenta acceso gratuito personal y educativo, con atribución visible, cobertura variable, zoom máximo 7, 100 solicitudes por minuto por IP y un solo esquema de colores. Desde enero de 2026 su plan de acceso libre conserva unas dos horas de radar observado y ha retirado los fotogramas futuros. La hora visible es la de generación del mosaico. [Condiciones de RainViewer](https://www.rainviewer.com/api.html) · [Cambios de la API](https://www.rainviewer.com/api/transition-faq.html).

El fondo cartográfico usa teselas estándar de OpenStreetMap con atribución en el mapa. La aplicación solicita solo el área visible y deja la caché HTTP de teselas al navegador. El Service Worker excluye las teselas de su caché. Los datos cartográficos se rigen por ODbL y el servidor público de teselas tiene su propia política de uso. [Política de teselas](https://operations.osmfoundation.org/policies/tiles/) · [Atribución y licencia](https://www.openstreetmap.org/copyright).

## Avisos oficiales y alertas propias

La pestaña Alertas consulta el relé CAP de LibreWXR por coordenadas. Ante un fallo del relé, intenta consultar el índice de MeteoGate si dispone del país y distingue las coincidencias aproximadas de área. Los enlaces a los organismos permiten consultar el estado directamente.

- **AEMET.** La API OpenData documenta avisos CAP y requiere clave. AEMET publica índices RSS y Atom sin clave, con ámbitos como Gipuzkoa y Gipuzkoa interior. Se pudo leer el índice del País Vasco, pero las dos rutas XML probadas devolvieron una página HTML de rechazo sin cabecera CORS desde el entorno de prueba. Se mantiene disponible la consulta oficial mediante enlace. [Avisos de AEMET](https://www.aemet.es/es/eltiempo/prediccion/avisos) · [Canales AEMET para el País Vasco](https://www.aemet.es/es/rss_info/avisos/pva).
- **Euskalmet.** La API de alertas requiere registro y un JWT firmado con claves de la agencia. La página pública de Meteoadversa es accesible y permite consultar la información oficial. [Meteoadversa](https://www.euskalmet.euskadi.eus/el-tiempo/meteoadversa/) · [Autenticación de la API](https://opendata.euskadi.eus/api-euskalmet/-/how-to-use-meteo-rest-services/).
- **LibreWXR.** Su API pública permite pedir los avisos CAP de fuentes oficiales por coordenadas. El relé devuelve GeoJSON con polígonos, título, descripción, ámbito, nivel CAP y enlace al aviso, sin credenciales. Una prueba CORS en Chromium devolvió HTTP 200 para Arrasate, sin avisos en ese momento, y dos entradas originales de AEMET para Centro de Lugo. El operador ofrece los datos de la instancia pública bajo CC BY 4.0, sujetos también a la atribución de cada fuente. La instancia pública se documenta como una demostración y su continuidad depende del operador. [API de alertas](https://github.com/JoshuaKimsey/LibreWXR/blob/main/docs/web-integration-guide.md#alerts-endpoint) · [Origen de los avisos y geocodificación](https://github.com/JoshuaKimsey/LibreWXR/blob/main/docs/alerts.md) · [Licencia](https://github.com/JoshuaKimsey/LibreWXR#license).
- **MeteoAlarm a través de MeteoGate.** La pasarela pública devolvió GeoJSON de avisos de AEMET con HTTP 200, CORS abierto y sin credenciales. La prueba para `ES`, `language=es-ES` y un intervalo de emisión de 24 horas devolvió 25 registros al indicar un instante RFC 3339 en `active`. La mayoría de las geometrías en línea resultaron ser rectángulos envolventes. Sus enlaces a CAP y polígonos exactos devolvieron datos útiles desde terminal, pero el alojamiento no envió cabecera CORS, por lo que un navegador de otro origen no puede leerlos como datos. El Atom español de MeteoAlarm también omitió esa cabecera. [Portal MeteoAlarm en MeteoGate](https://api.meteogate.eu/warnings/) · [Preguntas sobre el acceso público](https://meteogate.eu/faq/).
- **Alertas propias.** Se calculan con las previsiones de Open-Meteo y los umbrales locales guardados. Se muestran separadas de los avisos oficiales, con la ubicación y el estado de actualización de los datos. El temporizador de la PWA depende de que Android mantenga activa la aplicación. [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API).
