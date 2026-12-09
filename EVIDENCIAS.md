# Evidencias de integridad del carrito y rediseño

## 1. Riesgo inicial

Antes del saneamiento, añadí `Amanecer` (Bs. 85) y ejecuté la manipulación solicitada sobre `florilys_cart`: `price = 0.01` y `quantity = -5`. Al recargar, la implementación existente descartó la línea por cantidad menor que 1 y mostró el estado de carrito vacío; no presentó un total. No cobró Bs. 0.01, pero tampoco recuperó la línea con datos autoritativos.

Después asigné `localStorage.florilys_cart = 'null'` y recargué. La pantalla no quedó en blanco: el carrito apareció vacío y el efecto de persistencia reemplazó el valor por `[]`. Sí se registraron errores de validación duplicados en consola durante esa carga.

Para poder abrir la línea base, fue necesario aislar PostCSS en `vite.config.js`: Vite estaba heredando `C:\Users\hp pavillion\Downloads\postcss.config.js` desde `Downloads`, que requiere `tailwindcss` no instalado en el proyecto. No se modificó ese archivo externo ni se instaló ninguna dependencia.

## 2. Implementación elegida

- `src/utils/cartIntegrity.js`: listas blancas, validación de fecha local, saneamiento de carrito y checkout, límites, hidratación desde catálogo, totales y payload sin precios.
- `src/utils/cartIntegrity.test.js`: ocho pruebas con `node:test`, incluyendo manipulación, migración, idempotencia, límites y medianoche.
- `src/AppRoot.jsx`: lectura acotada y tolerante a fallas, saneamiento al cargar, escritura protegida, forma de línea mínima, límite al agregar, aviso de migración y ruta para producto inexistente.
- `src/pages/CartPage.jsx`: catálogo como fuente de nombre/imagen/precio, totales confiables, validación de checkout, pasos, cantidad limitada y confirmación simulada.
- `src/pages/ProductDetailPage.jsx`: validación JS de fecha y horario y límite de dedicatoria.
- `src/components/ui/ErrorBoundary.jsx`: recuperación amable que elimina solo las dos claves del carrito y recarga.
- `src/components/ui/Icon.jsx`, `src/components/layout/Header.jsx`: iconos SVG accesibles, navegación activa en detalle y animación del contador.
- `src/components/catalog/ProductCard.jsx`, `src/pages/HomePage.jsx`: jerarquía editorial, estado de adición, dimensiones de imágenes y carga prioritaria del hero.
- `src/utils/image.js`, `src/components/ui/Image.jsx`: propagación de dimensiones, `loading` y `decoding`.
- `src/legacy.css`, `src/florilys.css`: paleta marfil/salvia, arcos, grillas responsive, foco, estados de formulario, pasos y pétalos discretos.
- `src/main.jsx`: Error Boundary alrededor de la app.
- `package.json`: script `test` con Node nativo. En Windows/Node 24, `node --test src/utils/` no resolvió el directorio, por lo que se usa el patrón equivalente `node --test src/utils/*.test.js`.
- `vite.config.js`: se conserva la configuración preexistente `base: './'` y se añade aislamiento PostCSS local.
- `README.md`: actualiza la descripción de persistencia, las pruebas y el caso de medianoche.

No se modificaron `src/data/products.js` ni `package-lock.json`.

## 3. Casos ejecutados y resultados

### Pruebas automatizadas

En esta consola de Windows se usó `npm.cmd` porque PowerShell bloquea `npm.ps1` por política de ejecución. Salida real de `npm.cmd test`:

```text
> react-app@0.0.0 test
> node --test src/utils/*.test.js

✔ calcula totales desde el catálogo y aplica la tarifa vigente (2.862ms)
✔ descarta estructuras inválidas y ajusta cantidades fuera de rango (0.5543ms)
✔ ignora campos manipulados y conserva la dedicatoria como texto inerte (0.3352ms)
✔ aplica los límites exactos de cantidad, dedicatoria y fecha local (0.3025ms)
✔ fusiona claves repetidas, limita líneas y es idempotente (0.4637ms)
✔ sanea checkout y presenta referencias hidratadas desde el catálogo (0.2655ms)
✔ el payload de pedido no expone precios ni totales (0.2961ms)
✔ elimina caracteres de control sin convertir texto a HTML (0.0948ms)
ℹ tests 8
ℹ pass 8
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 105.697
```

Salida real de `npm.cmd run lint`:

```text
> react-app@0.0.0 lint
> eslint .
```

Salida real de `npm.cmd run build`:

```text
> react-app@0.0.0 build
> vite build

vite v8.3.1 building client environment for production...
✓ 45 modules transformed.
computing gzip size...
dist/index.html                   0.84 kB │ gzip:  0.45 kB
dist/assets/index-CTfE9vr4.css   21.31 kB │ gzip:  5.47 kB
dist/assets/index-BhMQtFp9.js   255.63 kB │ gzip: 79.57 kB

✓ built in 206ms
```

### Manipulación manual de almacenamiento

- Antes: `price = 0.01` + `quantity = -5` descartaba la línea y dejaba el carrito vacío, sin total.
- Después: los mismos valores cargaron `Amanecer` desde el catálogo a Bs. 85, ajustaron la cantidad a 1 y mostraron el aviso «Actualizamos tu carrito para mantener precios y datos correctos.» Con delivery, el subtotal fue Bs. 85 y el total Bs. 105. `localStorage` quedó con `{key,id,quantity,date,time,dedication}`, sin precio.
- Antes y después, `florilys_cart = 'null'` no dejó la app en blanco. Después se mostró el aviso y el valor persistido se normalizó a `[]`.

### Regresión manual en navegador

- Añadir desde tarjeta y detalle: correcto; detalle conserva fecha, horario y dedicatoria después de recargar.
- Cantidad: 2 × Amanecer produjo subtotal Bs. 170 y total Bs. 190 con delivery; eliminar dejó el carrito vacío.
- Límite: 10 unidades aceptadas; el intento 11 mostró «Máximo 10 unidades por ramo» y la tarjeta no mostró estado de éxito.
- Filtros de precio y tonos cálidos: correcto.
- Menú móvil: abre, cierra y responde al botón de cierre.
- Formulario de contacto: muestra confirmación.
- Checkout retiro + dedicatoria: completado. Checkout delivery + dirección + QR + dedicatoria: completado. Ambos vaciaron carrito y checkout, incluida la dirección persistida.
- Checkout inválido: mostró errores inline para nombre, email, teléfono, método de entrega y pago sin borrar lo escrito. En detalle, fecha pasada y horario ausente mostraron errores y no modificaron el carrito.
- Consola: cero errores/warnings en `/`, `/productos`, `/detalle?id=amanecer`, `/carrito`, `/nosotros` y `/contacto`.
- Imágenes: hero verificado con `900×1050`, `loading="eager"`, `decoding="async"`, `fetchpriority="high"`; tarjeta con `600×650`, `loading="lazy"`, `decoding="async"`.

### Responsive

El navegador integrado tiene escala efectiva de 125%; se compensó al configurar el viewport para probar las anchuras CSS objetivo. A 360, 390 y 768 px se observaron 2 columnas; a 1024 px, 3; a 1280 y 1440 px, 4. Las seis medidas terminaron sin overflow horizontal.

## 4. Capturas antes/después

Las capturas se realizaron en el navegador integrado durante esta sesión, pero la herramienta no las guardó como archivos dentro del repositorio.

- Antes, escritorio: inicio con hero en dos columnas; catálogo con productos; detalle de Amanecer; carrito vacío. En móvil de 390 px se capturó el inicio.
- Antes, no se capturaron `/productos`, `/detalle?id=amanecer` ni `/carrito` en móvil. No es posible reconstruir esas vistas previas sin volver al código anterior; si la consigna exige esos tres artefactos, deben tomarse desde una copia de la línea base.
- Después, escritorio y móvil: inicio, catálogo, detalle y carrito. Se aprecia fondo marfil, imágenes en arco, jerarquía editorial, navegación activa y resumen responsive. El carrito móvil muestra el resumen debajo de las líneas y controles táctiles de 44 px.

## 5. Caso límite propuesto

«Carrito guardado con fecha de entrega de hoy y reabierto después de medianoche»: con `today = new Date(2026, 10, 11)`, la línea para `2026-11-11` es válida; con `today = new Date(2026, 10, 12)`, `sanitizeCart` la descarta y devuelve `DATE_INVALID`. La prueba automatizada pasa.

Cantidad 10/11: 10 se acepta; 11 se recorta a 10 por `sanitizeCart` con `QTY_ADJUSTED`. En la UI, 10 se añadió y el intento 11 fue rechazado con el toast indicado. La prueba y el recorrido manual pasaron.

## 6. Limitaciones y observaciones pendientes de la iteración original

Este archivo conserva evidencia de una iteración anterior, centrada en el
carrito local. El flujo actual se integra con Supabase Cloud; por eso las
observaciones históricas de esta sección no describen todas las capacidades
actuales.

- En la versión inicial descrita aquí, la validación era principalmente del
  lado del cliente. El flujo actual usa Supabase para recalcular precio y stock
  en servidor y aplica políticas RLS.
- `boutique-1.jpg` pesa 5,502,666 bytes (5.50 MB), `boutique-2.jpg` 3,990,848 bytes (3.99 MB) y `boutique-3.jpg` 1,506,195 bytes (1.51 MB). Se recomienda generar formatos/tamaños optimizados; no se borraron ni renombraron.
- La consigna describe `README.md` y `styles.css` como documentación de una versión estática. En este workspace, el README inspeccionado ya describe React/Vite/SPA y se actualizó para esta implementación; no existe `styles.css`. Tampoco están presentes `src/index.css` ni `src/App.css`, por lo que no se modificaron.
- `public/_redirects` ya incluye las rutas SPA verificadas. El hosting debe respetar ese archivo al publicar para que las recargas directas funcionen.
- Las capturas originales mostraban «Contra entrega» en entrega y pago. La
  interfaz actual ya no ofrece esa opción para pedidos nuevos y conserva
  intactos los registros históricos.
- El pedido ya no es solo una simulación local: se registra mediante una RPC de
  Supabase. El QR que aparece en el checkout actual sí es únicamente visual,
  no se puede escanear y no procesa pagos.
