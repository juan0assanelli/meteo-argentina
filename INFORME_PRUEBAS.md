# Pruebas de Meteo Argentina v0.1.0

Pruebas realizadas el 4 de diciembre de 2026 con Node.js y Chromium 156 en Linux. Chrome se ejecutó en perfiles de prueba aislados. Para las conexiones HTTPS externas aceptó el certificado del proxy de Cloud durante la prueba. La aplicación distribuida usa HTTPS normal.

## Comprobaciones ejecutadas

| Prueba | Resultado |
| --- | --- |
| 1. Carga inicial | El panel abrió desde `/meteo-argentina/`. Cargaron los recursos y se mostraron el reloj, la ubicación predeterminada y el estado de la consulta. Sin excepciones de JavaScript. |
| 2. Datos reales | Open-Meteo devolvió la previsión de Arrasate y su zona Europe/Madrid. Durante la captura, la interfaz mostró 7 °C, 81 % de humedad y 260 m de visibilidad. También se recibieron y normalizaron datos reales de Ushuaia y Katmandú. |
| 3. Búsqueda y ubicación manual | El navegador buscó Ushuaia y consultó su previsión con la zona de Argentina. Las coordenadas introducidas a mano en Ajustes devolvieron datos reales de Katmandú. |
| 4. Geolocalización | Chromium recibió un permiso y coordenadas de París emulados. La aplicación consultó previsión real para esas coordenadas y adoptó Europe/Paris. |
| 5. Precipitación | Se comprobaron la serie real de 15 minutos, su aviso de posible interpolación y un horizonte seco. Con una entrada controlada, una barra de 1,2 mm en 15 minutos indicó 4,8 mm/h como intensidad equivalente. También se probaron el pico, los límites del episodio, la alternativa horaria y la ausencia de datos. |
| 6. Temperatura | El gráfico abrió a 24 h, con previsión y sensación térmica, bandas de día y noche, iconos y extremos. El selector de 48 h presentó 48 puntos. Se comprobaron selección por teclado y dedo, y cambios de hora de primavera y otoño. |
| 7. Siete días | Se mostraron siete días posteriores al actual, con icono, probabilidad, acumulado y barras de temperatura en una escala común. Al abrir un día se mostró su desglose horario. |
| 8. Actualización | Tiempo virtual de Chromium comprobó una sola consulta a Open-Meteo al alcanzar los 15 minutos. Dos pulsaciones manuales durante una misma consulta también produjeron una sola petición. |
| 9. Preferencias | El horario nocturno, la atenuación, el formato de 12 h y la ubicación persistieron al recargar. |
| 10. Pérdida y recuperación de Internet | Con red desactivada, la recarga mantuvo la previsión, la ubicación, el reloj y el tema, con un aviso visible. Al reconectar, el navegador consultó el pronóstico real y avanzó la hora de actualización guardada. |
| 11. Service Worker | Se precargaron 18 recursos bajo el ámbito `/meteo-argentina/`. La navegación sin red se sirvió desde el Service Worker. Una actualización de prueba cambió la caché y conservó la previsión y los ajustes. |
| 12. Compatibilidad con Pages | Se comprobó el subdirectorio exacto con un servidor local, rutas relativas y `start_url` y `scope` correctos. Open-Meteo aceptó consultas CORS con el origen previsto de Pages. La URL pública devolvió HTTP 404 y la prueba en producción queda pendiente de publicar el commit. |
| 13. Pantalla equivalente | Chromium emuló 360 × 800 píxeles CSS con DPR 3, equivalente a 1080 × 2400 píxeles, y la orientación horizontal 800 × 360. También se probó texto al 150 % en un ancho de 320 px. Las gráficas largas se desplazan dentro de su tarjeta y la página conserva el ancho de pantalla. |
| 14. Modo nocturno y estación | Se verificaron el horario automático, la atenuación visual y el reloj visible en estación. Con un duplicado de prueba de Wake Lock se comprobaron la solicitud, la liberación al ocultar la página, la recuperación al volver y la liberación al salir de estación. |
| 15. Instalabilidad | Chromium aceptó el manifiesto sin errores de instalación. Se verificaron 192 × 192 y 512 × 512, variantes maskable, inicio en el subdirectorio y modo standalone declarado. |

Las capturas de la entrega muestran datos reales de Arrasate en vertical y horizontal. Los valores citados corresponden a esa ejecución y cambian con el tiempo.

## Reproducción

Pasaron las 25 pruebas de `npm test`, que cubren normalización, episodios, visibilidad, alertas, almacenamiento y PWA. Para verificar la ruta de proyecto de Pages en Bash, ejecuta `METEO_BASE_PATH=/meteo-argentina/ npm start`. Abre la aplicación local, consulta los gráficos, cambia ubicación y tema desde Ajustes y recarga. Para reproducir la interrupción de red, espera a que el Service Worker esté activo, activa **Offline** en las herramientas de desarrollo y recarga. Restablece la red y comprueba la última actualización.

## Pendiente en el teléfono y en GitHub Pages

- Instalar en el Galaxy A32 físico y comprobar el icono, el inicio independiente, el giro y la pantalla completa con su versión de Chrome.
- Medir consumo y temperatura en uso prolongado. Comprobar Wake Lock tras bloquear la pantalla, volver de otra aplicación o activar el ahorro de batería.
- Confirmar la publicación del commit en `main` y repetir la prueba de instalación en la URL HTTPS pública. En este entorno, Git permite clonar el repositorio y carece de credenciales utilizables para enviar cambios.

[Guía del Galaxy A32](GUIA_SAMSUNG_A32.md) · [URL prevista de GitHub Pages](https://juan0assanelli.github.io/meteo-argentina/)
