# Análisis ER/CRUD e integración Supabase

> Entregable del modelo, matriz CRUD, regla prioritaria y riesgo:
> [`INFORME-MODELO-CRUD.md`](./INFORME-MODELO-CRUD.md).

## Fuente y lectura

Fuente: [Análisis Técnico y Seguridad Web — ER/CRUD](<../../Análisis Técnico y Seguridad Web  ER_CRUD.pdf>), 12 páginas. Se extrajo el texto y se revisaron visualmente el cuadro de atributos (p. 4), el diagrama ER (p. 5) y la matriz CRUD (p. 6). No fue necesario convertir el documento completo ni crear imágenes.

| Página | Contenido relevante de la fuente |
|---|---|
| 1 | Informe de arquitectura, entidades, operaciones CRUD y seguridad web. |
| 2 | SPA e-commerce con catálogo, carrito y simulación de pago; inicialmente sin backend ni BD. |
| 3 | Producto: id, nombre, precio, stock, categoría, imagen y destacado. |
| 4 | Tipos: id `string / number`, nombre `name / title`; categoría, stock e imagen opcionales. |
| 5 | Producto se relaciona con `0..*` `CarritoItem`; campos `id`, `producto`, `cantidad`, `subtotal`. |
| 6 | Matriz CRUD con Administrador, Todos, Cliente/Anónimo, Propietario, Cliente y Sistema. |
| 7 | El proyecto original usa mocks, estado local y `localStorage`; no tiene persistencia centralizada. |
| 8–10 | Precio, stock, subtotal y total deben ser autoritativos del servidor. |
| 11–12 | Middleware Express/JWT es ejemplo conceptual; se recomienda una API autoritativa. |

## Modelo implementado y decisiones

El PDF no define un modelo completo de Pedido ni identidades. Se incorporaron
solo las tablas necesarias para los flujos existentes, con las decisiones
confirmadas por el usuario: carrito/pedidos con sesión anónima Supabase Auth;
administración exclusiva para el UID fijo indicado; ningún usuario puede
autoconcederse privilegios desde registro, `user_metadata` o UI.
El usuario confirmó que los datos del catálogo que ya aparecen en el código son
reales; se copiaron sin cambios. El código no contiene cantidades de stock.

### `public.products`

| Columna | Tipo/clave | Null/default/restricción |
|---|---|---|
| `id` | `text`, PK | NOT NULL, 1–80 caracteres; conserva los IDs string existentes. |
| `name` | `text` | NOT NULL, 1–120 caracteres. |
| `type` | `text` | NOT NULL; conserva la categoría descriptiva actual del proyecto. |
| `category` | `text` | NULL; no se inventó un valor distinto del `type`. |
| `price` | `numeric(10,2)` | NOT NULL, `>= 0`. |
| `stock` | `integer` | NULL o `>= 0`; `NULL` significa no informado, no cero. |
| `color` | `text` | NOT NULL, 1–40 caracteres. |
| `image` | `text` | NOT NULL; conserva las rutas locales de imágenes existentes. |
| `description` | `text` | NOT NULL, default `''`. |
| `tags` | `text[]` | NOT NULL, default `{}`. |
| `featured` | `boolean` | NOT NULL, default `false`; los cuatro destacados corresponden a la selección de la página de inicio existente. |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `now()`; `updated_at` se actualiza con trigger. |

`ON DELETE RESTRICT` protege productos asociados a carritos o líneas de pedido.
Los ocho registros iniciales son una semilla idempotente (`ON CONFLICT DO
NOTHING`) derivada del catálogo existente. No se asignó stock ficticio.

### `public.cart_items`

- `id uuid` PK, default `gen_random_uuid()`.
- `user_id uuid` NOT NULL, default `auth.uid()`, FK a `auth.users(id) ON DELETE
  CASCADE`.
- `product_id text` NOT NULL, FK a Producto `ON DELETE RESTRICT`.
- `quantity integer` NOT NULL, entre 1 y 10; `delivery_date date`; `time_slot`
  restringido a `mañana`/`tarde`; `dedication text` default `''`, máximo 150.
- Unicidad por propietario/producto/fecha/horario; no persiste subtotal. El
  servidor calcula importes usando el catálogo vigente.
- Límite de 20 líneas aplicado también en el RPC, además del control de UI.
- RPCs serializan modificaciones por usuario. RLS solo permite al dueño leer
  sus ítems; las modificaciones del cliente pasan por esas funciones.

### `public.orders` y `public.order_items`

El formulario actual ya solicita nombre, correo, teléfono, método de entrega,
método de pago, dirección y dedicatoria; antes no los enviaba ni persistía.
`orders` guarda esos campos con `user_id`, `status='draft'`, subtotal, tarifa de
entrega y total. La recepción se elige entre retiro (Bs. 0) o delivery
(Bs. 20); el pago se elige aparte (QR, tarjeta o transferencia). `cash` queda
permitido solo para leer y conservar pedidos antiguos.
Antes de elegir recepción, envío y total se muestran pendientes. `order_items`
conserva nombre y precio unitario como snapshot,
cantidad, fecha, horario, dedicatoria y total de línea generado.

El QR del checkout es una simulación visual no escaneable y no procesa pagos.
La opción tarjeta solo registra la preferencia del cliente; no hay pasarela ni
captura de datos de tarjeta.

`create_order_from_cart` es una operación atómica: valida sesión y datos,
bloquea el carrito y productos, verifica stock confirmado/disponible, calcula
precios y total desde `products`, crea pedido y líneas, decrementa stock y
vacía el carrito. Una falla revierte la transacción. No hay `INSERT` directo en
pedidos. El cliente solo puede actualizar columnas de contacto/entrega mientras
el pedido siga en borrador; no puede cambiar total ni estado.

La migración `20261208170000_separate_delivery_and_payment.sql` añade un trigger
para rechazar nuevos pedidos con modalidad `cod` y recalcular envío/total en el
servidor cuando se cambia la modalidad de un borrador. Conserva los pedidos
históricos `cod` sin transformarlos. Se aplicó y su registro quedó confirmado
en `supabase migration list --remote`.

## Acceso y permisos

- Catálogo: lectura para `anon` y `authenticated`; escritura RLS solo si
  `auth.uid() = 67bcb45e-69d5-4053-95c9-7fc6a67c4c01`.
- Carrito: usuario anónimo autenticado (rol `authenticated`) crea/lee/actualiza/
  elimina exclusivamente su carrito. Otra sesión anónima no puede leer ni
  actualizar sus ítems.
- Pedidos: propietario y UID administrador pueden leer; el propietario puede
  actualizar datos permitidos solo en `draft`; solo administrador puede borrar.
  Las líneas siguen el acceso del pedido.
- No existe una interfaz de registro administrativo. La ruta `/admin` admite
  inicio de sesión por contraseña, pero vuelve a comprobar el UID fijo y RLS
  permanece como autoridad final.
- Se confirmó por una consulta booleana (sin recuperar ni mostrar correo) que
  el UID autorizado existe como usuario no anónimo y tiene email/contraseña
  configurados. El usuario confirmó que el panel carga, muestra productos y
  pedidos, y permite crear, editar y eliminar productos; no se incluyeron
  credenciales ni datos de cuenta.
- Los productos con stock NULL o insuficiente bloquean la creación del pedido
  con un mensaje explícito. El 2026-12-09, por solicitud de la usuaria, se fijó
  a 10 el stock de los ocho productos en Cloud y se verificó cada fila. La
  existencia física de esas unidades no fue comprobada por el asistente; debe
  verificarse antes de aceptar ventas.

## Correspondencia PDF → aplicación → comprobación

| Página | Entidad/operación | Flujo/archivo | Verificación |
|---|---|---|---|
| 3–6 | Producto / Leer | `src/services/store.js`, `src/AppRoot.jsx`, `src/pages/ProductsPage.jsx`, `src/pages/ProductDetailPage.jsx`, `src/pages/HomePage.jsx` | 8 productos Cloud leídos en la SPA; acceso público probado. |
| 6 | Producto / Crear, actualizar, eliminar | `src/pages/AdminPage.jsx` | El usuario confirmó que probó las tres operaciones desde el panel autorizado. RLS negó escritura a otro usuario anónimo. |
| 6 | Precio y stock / leer | Catálogo y detalle de producto | Precios Cloud visibles; stock NULL se muestra como pendiente de confirmación. |
| 6, 8 | Precio y stock / escribir | Formulario de `/admin` | Implementado; falta prueba con administrador y cantidades reales. |
| 5–7 | CarritoItem / CRUD | `src/AppRoot.jsx`, `src/pages/CartPage.jsx`, `src/services/store.js` | Crear, leer, actualizar, borrar; persistencia tras recargar e aislamiento entre dos sesiones anónimas comprobados. Registros de prueba eliminados. |
| 6, 9–10 | Pedido / crear, total autoritativo | `src/pages/CartPage.jsx`, RPC `create_order_from_cart` | El 2026-12-08 se creó y verificó el pedido de prueba `036b59f4-2cf4-4bb8-a213-a14882643cfd`: 1 Amanecer a Bs. 90, delivery Bs. 20, total Bs. 110; el servidor guardó el mismo subtotal, tarifa, total y línea. Stock antes: 1; después: 0. |
| 6 | Pedido / leer, actualizar borrador | `src/pages/MyOrdersPage.jsx` | La lectura del pedido tras reabrir `/pedidos` y desde el panel fue confirmada; guardar una edición del borrador sigue sin probarse. |
| 6 | Pedido / eliminar por administrador | `src/pages/AdminPage.jsx` | UI y RLS implementadas; falta probar el borrado de un pedido. |
| — | Contacto | `src/pages/ContactPage.jsx` | Formulario simulado, fuera de la matriz CRUD del PDF. |

## Estado remoto y evidencia

- Proyecto enlazado existente: `eavbhfjtulosusngihhp`, entorno `production`;
  no se creó otro proyecto.
- Auth anónimo habilitado mediante `supabase config push`. Antes de publicar,
  `supabase config diff --remote` mostró solo esa propiedad; después no mostró
  diferencias.
- Migraciones aplicadas y confirmadas en `supabase migration list --remote`:
  `20261120120000_storefront_schema.sql` y
  `20261120130000_grant_storefront_access.sql` y
`20261120140000_enforce_cart_line_limit.sql` y
`20261208170000_separate_delivery_and_payment.sql`. La segunda corrigió el
orden de grants; la tercera impone el máximo de líneas; la cuarta separa
recepción y pago sin transformar pedidos históricos `cod`.
- La migración `20261209110000_add_card_payment_and_remove_cash_for_new_orders.sql`
se aplicó y confirmó en Cloud: permite `card`, bloquea `cash` en pedidos
nuevos y preserva pedidos históricos.
- Prueba end-to-end aprobada en Cloud: el carrito mostró Bs. 90 y total
pendiente antes de elegir modalidad; al seleccionar delivery mostró envío de
Bs. 20 y total estimado Bs. 110. El RPC registró un borrador de una unidad con
subtotal Bs. 90, envío Bs. 20 y total Bs. 110; la consulta remota confirmó
los importes, la línea a Bs. 90 y el stock de Amanecer de 1 antes a 0 después.
El pedido permanece en producción; no se borró ni se restauró el inventario.
- Verificación remota de solo lectura posterior a la actualización de stock:
  ocho productos con stock 10, ningún stock NULL, dos líneas de carrito, seis
  pedidos y nueve líneas de pedido. No se leyeron datos personales.
- RLS está habilitado en las cuatro tablas. Permisos confirmados: sin lectura
  anónima de pedidos, sin inserción directa de pedidos ni cambio de estado;
  escritura de producto denegada a una sesión anónima distinta del administrador.
- Las comprobaciones previas (`lint`, 9 pruebas y build) pasaron antes de los
  cambios de esta retroalimentación; las comprobaciones actuales se registran
  después de ejecutarlas.
  Se usó `supabase db query --remote --read-only` para inspección, sin Docker.

## Pendientes indispensables

1. Revisar visualmente el estado de retiro en el checkout; los cálculos de
   retiro sin tarifa están cubiertos por pruebas unitarias. La revisión manual
   confirmó el estado pendiente y el delivery. La imagen del ramo en `/pedidos`
   también se verificó tras pasar el catálogo a la página.
2. Probar el guardado de cambios en un borrador desde la sesión propietaria y
   el borrado por administración solo con autorización; no se borró ningún
   pedido existente ni el pedido de prueba.
3. Confirmar físicamente las 10 unidades asignadas a cada producto antes de
   aceptar ventas; la actualización remota no verifica inventario físico.
4. Repetir `supabase migration list --remote` después de futuras migraciones;
   no usar `supabase db dump` (esa ruta requiere Docker en este entorno).
