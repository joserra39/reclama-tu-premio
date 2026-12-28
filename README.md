# reclama-tu-premio

Broma inofensiva para el **Día de los Santos Inocentes** (28 de diciembre). Promete un regalo de 100 €, simula durante un minuto un «hackeo» de película y termina explicando que era broma, con tres consejos para no caer en enlaces sospechosos.

## No hace nada malo

- Todo es texto, números aleatorios y animación. Los archivos, las IP (`10.x.x.x`) y los porcentajes son inventados.
- No pide permisos ni usa cámara, micrófono, ubicación, contactos, portapapeles, notificaciones o almacenamiento.
- No recoge ni envía datos y no usa cookies ni analíticas. Una política CSP en `index.html` bloquea además cualquier conexión.
- El tipo de navegador y de sistema que aparece sale de `navigator.userAgent`. Solo se muestra en pantalla.
- GitHub Pages, como cualquier alojamiento, puede registrar las visitas por su cuenta.

## Cómo salir antes

Toca la pantalla tres veces seguidas. Si no, el final llega solo a los 60 segundos.

## Antes de enviarlo

Compártelo con gente que conozcas y que vaya a tomárselo bien. Evítalo con personas que puedan asustarse de verdad o que tengan epilepsia fotosensible: la fase de pánico tiene destellos rojos, suaves y de uno por segundo. Con la opción «reducir movimiento» del móvil activada desaparecen los destellos y el temblor.

## Desplegar en GitHub Pages

1. Sube los archivos a la rama `main`.
2. En el repositorio, abre **Settings → Pages**.
3. En **Source** elige **Deploy from a branch**, rama `main` y carpeta `/ (root)`. Guarda.
4. En un par de minutos estará en `https://<tu-usuario>.github.io/reclama-tu-premio/`.

Si lo publicas en otra dirección, cambia `og:url` y `og:image` en `index.html`: la vista previa necesita la URL completa.

No hay build ni dependencias. Para verlo en local basta con abrir `index.html`.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `index.html` | Las cinco pantallas y los metadatos |
| `style.css` | Estilos y animaciones |
| `script.js` | Máquina de estados, canvas, sonido y vibración |
| `preview.png` | Imagen de la vista previa al compartir el enlace |
| `.nojekyll` | Evita que GitHub Pages procese el sitio con Jekyll |

Los tiempos de cada fase están en `TIMELINE`, al principio de `script.js`.

## Compatibilidad

Pensado para Chrome en Android y Safari en iOS. Al pulsar «Reclamar» se pone a pantalla completa donde el navegador lo permite, y sale sola en la revelación. En iPhone puede no haber pantalla completa ni vibración, porque dependen de lo que ofrezca Safari, y el modo silencio puede callar la alarma.
