# Meteo Argentina en el Samsung Galaxy A32

## Instalar la aplicación

1. Conecta el Galaxy A32 a Wi‑Fi y abre Chrome actualizado. Visita la dirección HTTPS de la aplicación publicada. [Abrir Meteo Argentina](https://juan0assanelli.github.io/meteo-argentina/)
2. Espera a que aparezcan la temperatura, los pronósticos y la hora de actualización. La localidad inicial es Arrasate, Gipuzkoa. Para cambiarla, toca el engranaje de **Ajustes** y busca una localidad, introduce coordenadas o autoriza la ubicación del teléfono.
3. En el menú **⋮** de Chrome, toca **Añadir a pantalla de inicio** y después **Instalar**. Algunas versiones muestran directamente **Instalar aplicación**. También puedes usar el botón de instalación de **Ajustes**, cuando Chrome lo habilite.
4. Vuelve a la pantalla de inicio de Android y abre el icono **Meteo Argentina**. La aplicación debería abrirse en su propia ventana, en modo independiente.

Las opciones de Chrome pueden variar según la versión del navegador. La PWA usa HTTPS y la ruta completa `/meteo-argentina/` para mantener sus recursos disponibles sin conexión. [Instalar aplicaciones web en Chrome para Android](https://support.google.com/chrome/answer/9658361?hl=es&co=GENIE.Platform%3DAndroid)

## Dejar el teléfono como estación

1. Coloca el teléfono en el soporte con la orientación que prefieras. En **Ajustes**, revisa la localidad, el formato de la hora y la frecuencia de actualización. La frecuencia inicial es de 15 minutos. El reloj usa la zona horaria de la localidad.
2. Activa **Mantener la pantalla encendida** y utiliza el control de modo estación o de pantalla completa. Chrome exige una interacción para pasar a pantalla completa. Puedes salir desde el control de la aplicación o desde Android.
3. En **Ajustes → Pantalla y modo nocturno**, elige el tema del sistema, un horario o el cambio según la salida y la puesta del sol. Activa **Atenuar la interfaz en modo nocturno** para reducir la luminosidad del contenido con el tema oscuro. Usa el panel rápido de Android para regular el brillo físico del teléfono.
4. Durante el día, mantén Meteo Argentina en primer plano. Chrome vuelve a solicitar Wake Lock al recuperar la ventana. El ahorro de batería, la batería baja y el cambio a otra aplicación pueden interrumpirlo. Si la pantalla se apaga, revisa **Ajustes → Pantalla → Tiempo de espera de pantalla**. En versiones compatibles, **Opciones de desarrollador → Mantener pantalla activa** permite prolongar el encendido mientras se carga.
5. Si el teléfono queda conectado al cargador de forma habitual, deja ventilación alrededor del soporte. Puedes activar la protección de batería de Samsung si tu versión de One UI la incluye. El tema oscuro, la atenuación y el pequeño desplazamiento periódico ayudan a reducir la exposición de elementos fijos en la pantalla.

Chrome puede suspender aplicaciones web en segundo plano y Android conserva el control del bloqueo, la orientación y el brillo físico. Para comprobar la disponibilidad de estas funciones, prueba la aplicación instalada en el propio Galaxy A32. [Screen Wake Lock API](https://developer.mozilla.org/docs/Web/API/Screen_Wake_Lock_API) · [Pantalla completa](https://developer.mozilla.org/docs/Web/API/Fullscreen_API)

## Comprobar el funcionamiento sin conexión

1. Abre Meteo Argentina con Wi‑Fi hasta ver la última actualización meteorológica.
2. Desactiva el Wi‑Fi y los datos móviles, cierra la ventana y abre de nuevo el icono. Deben seguir visibles el reloj, la última previsión disponible y el aviso **Sin conexión**.
3. Vuelve a conectar el Wi‑Fi. La aplicación debe intentar actualizarse automáticamente. También puedes pulsar el control de actualización manual.

Las preferencias y la última previsión se conservan en el almacenamiento local del sitio. Borrar esos datos desde Chrome elimina la configuración y la copia meteorológica guardada.

## Publicar y actualizar

El repositorio está previsto para GitHub Pages desde la raíz de la rama `main`, con HTTPS. Publica los archivos estáticos directamente en esa raíz, incluido `.nojekyll`. Conserva las rutas relativas de `index.html`, `manifest.webmanifest` y `sw.js`. Si modificas recursos precargados, incrementa `CACHE_VERSION` en `sw.js` antes de publicar para que Chrome detecte una nueva versión de la caché. [Configuración del origen de GitHub Pages](https://docs.github.com/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

Cuando termine un despliegue, abre la aplicación con conexión. Si ves **Aplicar actualización** en **Ajustes**, puedes usar ese botón para recargar. También puedes cerrar todas las ventanas de la PWA después de que se descargue la nueva versión y volver a abrirla. Los datos locales se conservan mientras sigas usando el mismo origen.

La instalación desde el lanzador, el encendido durante varias horas, la rotación física, el brillo y la reacción al ahorro de batería requieren una prueba manual en el Galaxy A32 y su versión concreta de Android, One UI y Chrome.
