# DKDOCS

**Todas tus herramientas PDF en un solo lugar.** Página web personal para trabajar con PDF desde el navegador, al estilo de iLovePDF, pero **privada**: los archivos se procesan en tu propio dispositivo y nunca se suben a ningún servidor.

## Herramientas

| Categoría | Herramientas |
|---|---|
| Organizar PDF | Unir · Dividir · Eliminar páginas · Extraer páginas · Ordenar · Escanear a PDF |
| Optimizar PDF | Comprimir · Reparar · OCR (español e inglés) |
| Convertir a PDF | JPG/imágenes a PDF · Word a PDF · PowerPoint a PDF · Excel a PDF · HTML a PDF |
| Convertir desde PDF | PDF a JPG · PDF a Word · PDF a PowerPoint · PDF a Excel · PDF a PDF/A |
| Editar PDF | Rotar · Números de página · Marca de agua · Recortar · Editar (texto, imágenes, formas, resaltado, dibujo) · Formularios |
| Seguridad | Desbloquear · Proteger (AES-256) · Firmar · Censurar · Comparar |
| PDF inteligente | Traducir PDF · PDF a Markdown |
| Utilidades | Contador de letras · Comparar texto o código · Generador de QR (con estilos, logo y descarga PNG/JPG/SVG/WEBP) |

## Publicarla en GitHub Pages (gratis)

1. Crea un repositorio nuevo en GitHub, por ejemplo `dkdocs` (público).
2. Sube **todo el contenido** de esta carpeta (incluido el archivo oculto `.nojekyll`).
   - Desde la web: **Add file → Upload files**, arrastra todo y **Commit changes**.
   - O con Git:
     ```bash
     git init
     git add .
     git commit -m "DKDOCS"
     git branch -M main
     git remote add origin https://github.com/TU-USUARIO/dkdocs.git
     git push -u origin main
     ```
3. En el repositorio ve a **Settings → Pages**.
4. En **Source** elige **Deploy from a branch**, rama `main`, carpeta `/ (root)` y pulsa **Save**.
5. En 1–2 minutos estará en `https://TU-USUARIO.github.io/dkdocs/`.
6. Ábrela en Chrome o Edge y pulsa **Instalar app** para tenerla como aplicación (también en el celular: menú ⋮ → *Agregar a la pantalla principal*). Después funciona incluso sin internet.

> **Probarla en tu PC antes de publicarla:** abre una terminal en esta carpeta y ejecuta `python -m http.server 8000`, luego entra a `http://localhost:8000`. (Abrir `index.html` con doble clic no funciona bien porque el navegador bloquea algunas funciones en archivos locales.)

## Notas importantes

- **Word, Excel, PowerPoint y HTML a PDF**: la conversión se hace en el navegador, así que diseños muy complejos (gráficos, SmartArt, columnas, cuadros de texto) pueden verse simplificados. Word, Excel y HTML tienen además el botón *Imprimir / Guardar como PDF* que conserva el texto seleccionable.
- **PDF a Word / Excel / Markdown / Traducir** necesitan PDF con texto. Si el PDF es escaneado, usa primero **OCR PDF**.
- **Traducir PDF** usa el traductor integrado de Chrome/Edge en computador (versión reciente). En otros navegadores ofrece exportar el texto a Word para traducirlo en Google Traductor.
- **Firmar PDF** pone una firma visual (imagen); no es una firma digital certificada.
- **Censurar** convierte en imagen solo las páginas censuradas para que el texto tapado no se pueda recuperar.
- **Comprimir** en nivel *Extrema* y **PDF/A** en modo *Máxima compatibilidad* convierten las páginas en imagen (el texto deja de ser seleccionable).
- **Desbloquear** solo funciona si conoces la contraseña.

## Estructura

```
index.html              Página principal
css/app.css             Estilos (modo claro y oscuro)
js/core.js              Utilidades compartidas
js/app.js               Inicio, navegación y espacio de trabajo
js/tools/*.js           Cada grupo de herramientas
libs/                   Librerías de terceros (ver libs/LICENSES.md)
sw.js                   Funcionamiento sin internet
manifest.webmanifest    Datos para instalarla como app
```

Si cambias archivos, sube la versión en `sw.js` (`dkdocs-v1` → `dkdocs-v2`) para que los navegadores carguen lo nuevo.
