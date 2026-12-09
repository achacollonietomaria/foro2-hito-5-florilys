# Configuración e integración Supabase

## Entorno y herramientas

- Sistema: Windows x64.
- Aplicación: React 19, Vite, JavaScript y npm.
- Node.js `v24.19.0`; npm `11.17.0`.
- Supabase CLI `3.2.0`, como dependencia de desarrollo local `supabase`.
- SDK de aplicación: `@supabase/supabase-js`.
- No se instaló ni utilizó Docker.

Comandos en PowerShell:

```powershell
npm.cmd install
npx.cmd supabase --version
npx.cmd supabase projects list
npm.cmd run dev
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## Proyecto y Auth Cloud

- `supabase init` completado y proyecto actual enlazado:
  `eavbhfjtulosusngihhp` (`production`, región `us-west-2`).
- CLI autenticada; no se creó un proyecto remoto duplicado.
- Supabase Auth anónimo está habilitado para asociar carritos y pedidos a una
  sesión de navegador. La configuración se publicó después de verificar que el
  único cambio era `auth.enable_anonymous_sign_ins`; `supabase config diff
  --remote` quedó sin diferencias.
- La cuenta de administración solo se autoriza por UID
  `67bcb45e-69d5-4053-95c9-7fc6a67c4c01` en RLS. No se debe asignar este acceso
  con `user_metadata`, formularios de registro o flags del cliente.
- Se confirmó que ese UID corresponde a un usuario Auth no anónimo con email y
  contraseña configurados; esos valores no se recuperaron ni mostraron.
- La interfaz administrativa está en `/admin`. Inicia sesión con la cuenta ya
  autorizada; no compartas su contraseña por chat ni la guardes en `.env`.

## Variables de entorno

Vite utiliza:

- `VITE_SUPABASE_URL`: URL Cloud del proyecto vinculado.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: clave pública publishable del mismo proyecto.

`.env.local` contiene los valores reales y está ignorado por Git. `.env.example`
solo contiene marcadores. Las claves `secret` y `service_role` no pertenecen al
navegador ni al repositorio.

En Netlify, define esas dos variables en la configuración del sitio para el
contexto de publicación y vuelve a desplegar. Si faltan, la tienda muestra un
mensaje de configuración en vez de quedarse en blanco.

El cliente centralizado está en `src/lib/supabase.js`; las consultas/Auth están
en `src/services/store.js`.

## Base de datos y permisos

Migraciones remotas aplicadas:

1. `supabase/migrations/20261120120000_storefront_schema.sql` — catálogo,
   carrito, pedidos, líneas, funciones transaccionales, RLS y semilla de ocho
   productos.
2. `supabase/migrations/20261120130000_grant_storefront_access.sql` — grants
   mínimos para Data API/RPC tras verificar el orden de permisos.
3. `supabase/migrations/20261120140000_enforce_cart_line_limit.sql` — refuerza
   en servidor el máximo de 20 líneas del carrito.
4. `supabase/migrations/20261208170000_separate_delivery_and_payment.sql` —
   aplicada y confirmada en el historial remoto. Separa recepción de pago,
   conserva pedidos históricos `cod`, rechaza `cod` en pedidos nuevos y
   recalcula tarifa/total en el servidor al cambiar la modalidad.
5. `supabase/migrations/20261209110000_add_card_payment_and_remove_cash_for_new_orders.sql` —
   aplicada y confirmada en Cloud. Añade tarjeta como método de pago, rechaza
   `cash` en pedidos nuevos y conserva valores históricos.

El checkout muestra un QR únicamente simulado (no escaneable, no procesa pagos)
y permite seleccionar tarjeta, pero no está conectada a una pasarela. No se
solicitan datos de tarjeta.

Se confirmó el historial remoto, RLS en las cuatro tablas, políticas, permisos
por tabla/columna y conteos de filas. Las políticas del catálogo autorizan
escritura solo al UID administrativo fijo; pedidos no permiten inserción
directa ni al cliente cambiar su estado; pedidos y carrito se aíslan por
propietario.

El 2026-12-09, por solicitud de la usuaria, se estableció `stock = 10` para los
8 productos de Supabase Cloud. La actualización remota se verificó producto
por producto y no quedan valores `NULL`. Esta cantidad fue asignada a petición
de la usuaria; la existencia física del inventario debe confirmarse antes de
aceptar ventas. La función de pedido bloquea filas, calcula el precio y total
en servidor, descuenta stock, crea snapshots y vacía el carrito en una
transacción; rechaza artículos sin stock confirmado o suficiente.

Consulta el análisis y las pruebas detalladas en
[`docs/supabase-integration/ANALISIS.md`](./docs/supabase-integration/ANALISIS.md)
y el estado por operación en
[`docs/supabase-integration/CHECKLIST.md`](./docs/supabase-integration/CHECKLIST.md).
El modelo y la matriz CRUD están en
[`docs/supabase-integration/INFORME-MODELO-CRUD.md`](./docs/supabase-integration/INFORME-MODELO-CRUD.md).

## Archivos de integración

- `supabase/config.toml` — configuración alineada al remoto; Auth anónimo
  habilitado.
- `supabase/migrations/` — esquema, funciones, RLS, permisos y semilla.
- `src/lib/supabase.js` — cliente centralizado.
- `src/services/store.js` — Auth, catálogo, carrito y pedidos.
- `src/AppRoot.jsx` — sesión anónima y carga de datos Cloud.
- `src/pages/CartPage.jsx` — carrito remoto y checkout.
- `src/pages/AdminPage.jsx` — administración protegida de catálogo/inventario y
  borrado de pedidos.
- `src/pages/MyOrdersPage.jsx` — lectura y edición de borradores del propietario.
- `src/pages/ProductsPage.jsx`, `src/pages/ProductDetailPage.jsx`,
  `src/pages/HomePage.jsx` y `src/components/catalog/ProductCard.jsx` — catálogo
  Cloud.
- `.env.example`, `.gitignore`, `docs/supabase-integration/ANALISIS.md` y
  `docs/supabase-integration/CHECKLIST.md` y
  `docs/supabase-integration/INFORME-MODELO-CRUD.md`.

## Verificaciones y tareas pendientes

Verificado:

- `npm.cmd run lint`, `npm.cmd test` (14 pruebas) y `npm.cmd run build` pasan
  con los cambios locales de recepción/pago.
- Lectura de catálogo, CRUD del carrito desde la SPA, persistencia tras
  recargar, aislamiento entre dos sesiones anónimas y rechazo de escritura de
  catálogo por sesión no administradora.
- El servidor rechaza pedidos cuando no hay stock confirmado y conserva el
  carrito para artículos sin stock confirmado o suficiente.
- Prueba de pedido autorizada en Cloud, 2026-12-08: el checkout confirmó un
  Amanecer (1 × Bs. 90) con delivery de Bs. 20; el RPC devolvió total Bs. 110.
  La consulta remota confirmó el borrador, su línea, subtotal Bs. 90, tarifa
  Bs. 20 y total Bs. 110. El stock pasó de 1 a 0. Pedido:
  `036b59f4-2cf4-4bb8-a213-a14882643cfd`. Se mantiene el borrador y no se
  restauró el stock.
- Las cuatro migraciones locales coinciden con las aplicadas en remoto; no hay
  diferencias de configuración.
- Verificación remota posterior al cambio de inventario: 8 productos, los 8
  con stock 10, ninguno con stock desconocido; 2 líneas de carrito, 6 pedidos y
  9 líneas de pedido. La verificación no leyó datos personales.
- La ruta local `/admin` responde HTTP 200. El usuario confirmó que el panel
  carga, muestra productos y pedidos, y permite crear, editar y eliminar
  productos.
- En Chrome, `/pedidos` mostró el pedido guardado y sus líneas al volver a abrir
  la ruta en el mismo perfil. La imagen del producto se validó en la vista local;
  se corrigió el paso del catálogo a esa página para mostrarla. No se guardaron
  cambios del formulario.
- Se ajustó la presentación de las líneas de pedido para mostrar imagen grande,
  tipo, nombre y precio como en el catálogo, seguidos de cantidad, fecha/hora,
  dedicatoria y subtotal. Se confirmó visualmente en `/pedidos`; también se
  corrigió el paso del catálogo para cargar la imagen del producto.

Pendiente: confirmar que existen físicamente las 10 unidades asignadas a cada
producto antes de aceptar ventas; probar guardar una edición del borrador y el
borrado de un pedido con autorización. No envíes contraseñas por chat.

Para inspeccionar cambios antes de migrar:

```powershell
npx.cmd supabase migration list --remote
npx.cmd supabase db push --dry-run --remote
npx.cmd supabase db push --remote
npx.cmd supabase migration list --remote
npx.cmd supabase config diff --remote
```
