# Informe de desarrollo · Meteo Argentina v0.1.0

## Punto de partida

El repositorio público tenía `main` en `58dcb4a` al comenzar. Su árbol contenía las fuentes, los recursos, una copia de distribución y un archivo `pages.yml` dentro de una carpeta cuyo primer carácter era un acento grave literal. GitHub Actions busca sus flujos en `.github/workflows/` y esa carpeta no coincidía con la ruta reconocida. En la raíz faltaba `index.html`. La URL pública respondía HTTP 404. [Commit inicial inspeccionado](https://github.com/juan0assanelli/meteo-argentina/commit/58dcb4a) · [Sitio previsto](https://juan0assanelli.github.io/meteo-argentina/).

Se compararon los archivos fuente y los recursos de la subida con el trabajo anterior. Los archivos comunes coincidían byte a byte. Se conservaron en una sola copia en la raíz de la aplicación y se adaptaron a los requisitos de la v0.1.0. El contenido original, incluido el flujo ubicado en la ruta incorrecta, permanece en el historial de Git. La configuración indicada de GitHub Pages publica directamente `main` desde `/(root)`, con HTTPS. Ese modo permite publicar los archivos estáticos de la raíz sin un flujo de compilación propio. [Configuración de fuentes de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Arquitectura

| Ruta | Función |
| --- | --- |
| `index.html`, `src/app.js`, `src/app.css` | Estructura, presentación responsive, navegación, ajustes y coordinación de actualizaciones. |
| `src/weather.js` | Consulta, validación y normalización de Open-Meteo. Cálculo de episodios y resúmenes meteorológicos. |
| `src/charts.js`, `src/charts.css` | Vista interactiva de precipitación y temperatura, rangos de consulta y previsión diaria. |
| `src/station.js`, `src/storage.js` | Tema, hora local, pantalla activa, desplazamiento sutil y persistencia de configuración y previsiones. |
| `src/radar.js`, `src/alerts.js`, `src/radar-alerts.css` | Vistas secundarias, cargadas según el uso. |
| `manifest.webmanifest`, `sw.js`, `assets/` | Identidad instalable, iconos normales y adaptables, diseño inicial y recursos estáticos sin conexión. |
| `server.mjs`, `tests/` | Servidor de desarrollo y pruebas automatizadas. |

El navegador llama a Open-Meteo por HTTPS. El pronóstico y la ubicación se consultan directamente en las API del proveedor. La búsqueda usa GeoNames a través de Open-Meteo. La geolocalización del navegador depende del permiso de la persona usuaria. La aplicación conserva las preferencias en el dispositivo y calcula los horarios con la zona local IANA devuelta para la ubicación. El proveedor procesa las coordenadas utilizadas para la consulta. [Informe de las API](INFORME_APIS.md) · [Términos y privacidad del proveedor](https://open-meteo.com/en/terms).

Las rutas para los recursos, `start_url`, `scope` y el registro del Service Worker son relativas. Así, el mismo árbol funciona bajo `/` durante el desarrollo y bajo `/meteo-argentina/` en el sitio del repositorio. El servidor local admite `METEO_BASE_PATH` para verificar el subdirectorio. La caché del Service Worker conserva el panel y sus recursos estáticos con una versión explícita. El almacenamiento local conserva la última previsión válida por ubicación y los ajustes. Las teselas y los avisos se consultan cuando se abre su vista.

## Funcionalidades

- **Inicio.** Datos actuales legibles en una pantalla en vertical, con reordenación en horizontal. Consulta el reloj local, el estado de la última actualización, las temperaturas y las métricas de humedad, presión, viento, ráfagas e índice UV.
- **Precipitación.** Cada barra representa milímetros acumulados en su intervalo. La intensidad en mm/h se calcula a partir de la duración del tramo para el color y los detalles. Los acumulados del episodio suman cantidades en milímetros. El resumen estima el inicio, el máximo, la duración y el final con los datos disponibles. La interfaz indica si la resolución es de 15 minutos o de una hora. En Arrasate se comprobó cobertura nativa de 15 minutos a corto plazo, pero la respuesta automática de Open-Meteo puede mezclar o interpolar modelos. Las horas representan estimaciones del pronóstico.
- **Temperatura y previsión.** El gráfico parte de 24 horas y permite consultar 12 o 48. Marca la hora actual, los extremos y los cambios de día y noche, con iconos y valores consultables. La vista de siete días incluye barras térmicas, máxima, mínima, probabilidad y precipitación acumulada. Los datos solares muestran salida, puesta y duración del día. La visibilidad se incorpora cuando la devuelve la fuente.
- **Estación y datos recientes.** La frecuencia inicial es de 15 minutos y puede cambiarse. El panel incluye actualización manual y evita duplicar consultas en curso. Cuando falla una petición, conserva la última previsión válida y puede reintentar al recuperar la red. Con Wake Lock compatible y autorizado, el panel pide mantener la pantalla activa y vuelve a solicitarlo al regresar a primer plano. La pantalla completa, el tema nocturno y la atenuación visual pueden ajustarse desde la interfaz.
- **Servicios secundarios.** El radar muestra fotogramas observados de RainViewer. Los avisos CAP, cuando están disponibles, se consultan a través de LibreWXR, con respaldo de MeteoGate. Las alertas propias se calculan con Open-Meteo y los umbrales locales. [Fuentes y alcance de los datos](INFORME_APIS.md).

## Límites operativos y publicación

El modo oscuro y la atenuación reducen la luminancia de la interfaz. El brillo físico del panel, el bloqueo de pantalla, el ahorro de batería y el cierre de aplicaciones dependen de Android y Chrome. Wake Lock puede perderse por batería baja, al dejar de estar visible o por decisión del sistema. El desplazamiento sutil reduce la permanencia de elementos en un mismo lugar y complementa las pausas de pantalla. El funcionamiento físico prolongado debe comprobarse en el teléfono. [Guía del Samsung Galaxy A32](GUIA_SAMSUNG_A32.md) · [Wake Lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API).

La publicación está preparada para `main` y requiere que GitHub reciba el commit. La comprobación de escritura falló por falta de autenticación de GitHub en el entorno de trabajo, y la URL prevista devolvió HTTP 404 al consultarla el 4 de diciembre de 2026. La validación local y la comprobación del sitio publicado se identifican por separado en el informe de pruebas. [Informe de pruebas](INFORME_PRUEBAS.md) · [URL de GitHub Pages](https://juan0assanelli.github.io/meteo-argentina/).

## Posibles mejoras de la v0.2.0

- Validar una sesión prolongada en un A32 real, con medición de consumo, temperatura, legibilidad nocturna y comportamiento al bloquear y desbloquear el teléfono.
- Detectar y mostrar la procedencia meteorológica de cada intervalo cuando una fuente lo permita. Evaluar pronóstico inmediato basado en radar para la región de la ubicación elegida.
- Mejorar la accesibilidad de los gráficos con TalkBack y usuarios de texto ampliado. Ampliar la validación en ubicaciones de ambos hemisferios y en los cambios de hora.
