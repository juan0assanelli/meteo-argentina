# Meteo Argentina

**v0.1.0** · Estación meteorológica doméstica para el Samsung Galaxy A32. La aplicación es una PWA en español que empieza en Arrasate/Mondragón, Gipuzkoa, y obtiene previsiones de Open-Meteo para la ubicación elegida.

Una vez alojada por HTTPS, la aplicación instalada consulta los datos directamente desde el teléfono. El ordenador puede estar apagado. El uso personal se ajusta al acceso gratuito no comercial de Open-Meteo. [Condiciones de Open-Meteo](https://open-meteo.com/en/terms).

## Instalar y usar

1. Cuando la publicación esté disponible, abre la aplicación en Chrome desde el teléfono. [Meteo Argentina en GitHub Pages](https://juan0assanelli.github.io/meteo-argentina/).
2. En el menú de Chrome, elige **Instalar aplicación** o **Añadir a pantalla de inicio**. Confirma la instalación y ábrela desde el nuevo icono.
3. En **Ajustes**, busca una localidad, introduce coordenadas o elige **Detectar mi ubicación**. Allí puedes elegir unidades, formato horario, frecuencia de actualización y tema.
4. Activa **Modo estación** para el uso en soporte. Configura la pantalla activa y el modo nocturno según la hora o el amanecer y atardecer locales. [Guía del Samsung Galaxy A32](GUIA_SAMSUNG_A32.md).

En **Inicio**, el panel muestra el tiempo actual, los episodios previstos de lluvia, la evolución horaria de la temperatura y los próximos siete días. Pulsa una barra o un punto para leer sus valores. **Detalle** amplía la consulta y **Radar** y **Alertas** quedan disponibles como vistas secundarias.

La primera consulta necesita conexión. Si luego se interrumpe, la aplicación conserva la última previsión válida guardada para esa ubicación, identifica su antigüedad y mantiene activo el reloj mientras la aplicación esté abierta. Las condiciones actuales de Open-Meteo son estimaciones del modelo.

## Desarrollo local

Usa Node.js 18 o posterior y ejecuta el comando desde la raíz del repositorio.

```sh
npm start
```

Abre el panel local en el puerto 3000. [Meteo Argentina local](http://localhost:3000/).

Ejecuta la batería automatizada desde la misma carpeta.

```sh
npm test
```

Para reproducir la ruta de GitHub Pages en un terminal Bash, inicia el servidor con `METEO_BASE_PATH=/meteo-argentina/ npm start`. [Vista local bajo el subdirectorio](http://localhost:3000/meteo-argentina/).

El panel usa HTML, CSS y módulos JavaScript estáticos. Node se usa para servir los archivos y ejecutar las pruebas durante el desarrollo. La raíz contiene `index.html`, `manifest.webmanifest` y `sw.js`. `src/` contiene la interfaz, el proveedor, los gráficos y los controles de estación. `assets/` contiene los iconos y la fotografía. [Informe de desarrollo](INFORME_DESARROLLO.md).

## Publicación

GitHub Pages está configurado para publicar `main` desde `/(root)`. Los archivos de la aplicación se sirven tal como están en el repositorio. `.nojekyll` indica a Pages que no procese los archivos con Jekyll. La publicación se activa cuando el commit de esta versión llega a `main`.

El 4 de diciembre de 2026 la URL pública devolvía HTTP 404. La comprobación de escritura de Git falló por falta de autenticación en el entorno de trabajo. El estado de la publicación debe confirmarse después de que GitHub reciba el commit. [Repositorio](https://github.com/juan0assanelli/meteo-argentina) · [URL prevista](https://juan0assanelli.github.io/meteo-argentina/).

## Documentación

- [Cambios de la versión](CHANGELOG.md)
- [Desarrollo y arquitectura](INFORME_DESARROLLO.md)
- [Pruebas, resultados y cobertura](INFORME_PRUEBAS.md)
- [Instalación y configuración en el A32](GUIA_SAMSUNG_A32.md)
- [Fuentes y resolución meteorológica](INFORME_APIS.md)
- [Licencia MIT](LICENSE) y [atribuciones](ATRIBUCIONES.md)
