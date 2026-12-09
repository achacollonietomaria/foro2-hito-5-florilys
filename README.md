# Florilys

SPA para una florería, construida con React 19 y Vite. La interfaz y el contenido están en español; los productos e imágenes se sirven localmente.

## Enlaces

- Repositorio: https://github.com/achacollonietomaria/foro2-hito-5-florilys
- Sitio publicado: https://marvelous-pika-cdf402.netlify.app/

## Ejecutar

Requiere Node.js y npm:

```sh
npm install
npm run dev
```

Antes de ejecutar, copia `.env.example` a `.env.local` y configura
`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` con los valores públicos
del proyecto Supabase. No coloques claves `secret` ni `service_role` en el
navegador.

Para validar la compilación y el estilo:

```sh
npm run build
npm run lint
npm test
```

## Publicar en Netlify

Configura el sitio con estos valores:

- Comando de build: `npm run build`
- Directorio de publicación: `dist`
- Directorio base: vacío
- Variables de entorno del sitio: `VITE_SUPABASE_URL` y
  `VITE_SUPABASE_PUBLISHABLE_KEY`, correspondientes al proyecto de Supabase.
  Configúralas en Netlify y vuelve a desplegar; no uses claves `secret` ni
  `service_role` en el navegador.

El archivo `public/_redirects` se copia durante el build y redirige las rutas
de la SPA a `index.html`, para que las rutas internas funcionen también al
abrirlas directamente.

## Publicar en GitHub Pages

Para generar el sitio con la ruta base del repositorio:

```sh
npm run build:github-pages
```

Este comando configura los recursos y las imágenes bajo
`/foro2-hito-5-florilys/`. Para Netlify, usa `npm run build`, que publica
desde la raíz del dominio. También genera `404.html` para que GitHub Pages
pueda cargar la SPA al abrir directamente una ruta interna.

## Estructura de la SPA

- `src/main.jsx`: monta React en `#root`.
- `src/AppRoot.jsx`: coordina rutas, sesión anónima, catálogo y carrito.
- `src/pages/`: vistas de inicio, catálogo, detalle, carrito, contacto y nosotros.
- `src/services/store.js`: acceso a Supabase para catálogo, carrito y pedidos.
- `src/lib/supabase.js`: cliente centralizado de Supabase.
- `supabase/migrations/`: esquema, funciones transaccionales y políticas RLS.
- `src/data/products.js`: datos base para pruebas y saneamiento.
- `src/legacy.css` y `src/florilys.css`: estilos de la interfaz actual.

Las rutas principales son `/`, `/productos`, `/detalle?id=amanecer`, `/carrito`, `/nosotros` y `/contacto`. La navegación interna actualiza la URL sin recargar la SPA.

## Integración con Supabase

La aplicación obtiene el catálogo y guarda el carrito y los pedidos en Supabase
Cloud. La sesión anónima asocia los datos al navegador. El servidor valida el
stock y calcula los totales al registrar un pedido; las políticas RLS limitan
el acceso a los datos del propietario y del administrador autorizado.

El selector de pago incluye QR simulado, tarjeta y transferencia. El QR de
demostración no se puede escanear ni procesa transacciones; no hay pasarela de
tarjeta ni se solicitan datos de tarjeta.

## Mejora de accesibilidad: saltar al contenido principal

**Antes:** para llegar con el teclado al contenido de una página, había que avanzar elemento por elemento desde el inicio y recorrer la cabecera compartida.

**Cambio aplicado:** se agregó al inicio de la SPA el enlace «Saltar al contenido principal». Permanece oculto durante el uso normal y aparece al recibir el foco del teclado. El componente reutilizable `Main` proporciona a todas las páginas el destino común, enfocable y con el identificador `main-content`.

**Decisión:** un enlace de salto mejora la navegación por teclado y lectores de pantalla con un cambio pequeño, sin duplicar controles por página ni alterar el diseño visual existente.

**Verificación:** ejecutar `npm run build` y `npm run lint`. En el navegador, cargar cualquiera de las rutas, presionar `Tab` para revelar el enlace y `Enter` para saltar al contenido. Comprobar que el foco llega al contenido principal y que la página conserva su presentación normal al no usar el teclado.

**Evidencia para la actividad:** tomar una captura con el enlace visible tras presionar `Tab` y otra después de activarlo, mostrando el contenido principal de una página.
