# Hito 4 — Informe final de integración React y Supabase

**Proyecto:** Florilys, tienda web de ramos.  
**Stack:** React 19, Vite, JavaScript, Supabase Auth y PostgreSQL.  
**Objetivo:** completar una vertical slice desde el catálogo en React hasta la
persistencia y autorización de carrito y pedidos en Supabase Cloud.

## 1. Resumen ejecutivo

La aplicación consulta el catálogo remoto, guarda el carrito asociado a una
sesión de navegador, crea pedidos mediante una función transaccional del
servidor y permite consultar el historial. El panel administrativo gestiona
productos. RLS protege las tablas expuestas por la API.

El usuario confirmó que `/admin` carga, muestra productos y pedidos, y que
probó crear, editar y eliminar productos. En pruebas previas, el pedido del
cliente volvió a aparecer al reabrir `/pedidos` en el mismo perfil del
navegador. No se afirma que se hayan probado la edición del pedido en borrador
ni el borrado administrativo de pedidos. El nuevo diseño de las líneas del
pedido compila, pero falta la confirmación visual final en el navegador.

## 2. Ejecución y repositorio

- **Página principal local:** [http://localhost:5173/](http://localhost:5173/).
- **Catálogo:** [http://localhost:5173/productos](http://localhost:5173/productos).
- **Pedidos:** [http://localhost:5173/pedidos](http://localhost:5173/pedidos).
- **Administración:** [http://localhost:5173/admin](http://localhost:5173/admin).
- **Repositorio de destino:** [achacollonietomaria/pagina-web-florilys-foro-3](https://github.com/achacollonietomaria/pagina-web-florilys-foro-3), rama `main`.

Las rutas `localhost` son evidencia de ejecución local: solo funcionan en el
equipo donde Vite está activo. No representan un despliegue público. El
repositorio de destino es público; se debe comprobar en GitHub que el commit
final se haya publicado. Esta sesión no hizo commit ni push.

## 3. Qué se configuró y aplicó en Supabase

- Se reutilizó y enlazó el proyecto Cloud existente; no se creó un proyecto
  duplicado.
- Supabase CLI 3.2.0 y `@supabase/supabase-js` están configurados en el
  proyecto.
- Se habilitó Auth anónimo para que cada navegador tenga una identidad de
  propietario para su carrito y pedidos. La cuenta administrativa requiere la
  identidad autorizada y acceso verificado por RLS.
- Se aplicaron y se verificó el historial de tres migraciones:
  1. `20261120120000_storefront_schema.sql`: tablas, restricciones, funciones
     transaccionales, RLS, permisos y catálogo inicial.
  2. `20261120130000_grant_storefront_access.sql`: grants mínimos para las
     consultas y funciones permitidas.
  3. `20261120140000_enforce_cart_line_limit.sql`: máximo de 20 líneas de
     carrito impuesto también en servidor.
- `supabase config diff --remote` quedó sin diferencias no intencionadas
  después de habilitar los inicios de sesión anónimos.
- No se instaló ni utilizó Docker. La aplicación web se ejecuta en React/Vite;
  Supabase proporciona el backend, no el hosting público de la página.

## 4. Modelo de datos

| Tabla | Campos y restricciones | Relaciones |
|---|---|---|
| `products` | `id text` PK; `name`, `type`, `color`, `image` obligatorios; `category text` nullable; `price numeric(10,2) >= 0`; `stock integer >= 0` o `NULL` si no está confirmado; `description text`; `tags text[]`; `featured boolean`; `created_at`, `updated_at timestamptz`. | Un producto puede tener muchas líneas de carrito y líneas de pedido. `ON DELETE RESTRICT` impide borrar productos aún referenciados. |
| `cart_items` | `id uuid` PK; `user_id uuid`; `product_id text`; `quantity` de 1 a 10; `delivery_date date`; `time_slot` limitado a mañana/tarde; `dedication` máximo 150; marcas de tiempo. Unicidad por propietario/producto/fecha/horario. | FK a usuario de Supabase Auth y a `products`. |
| `orders` | `id uuid` PK; `user_id uuid`; nombre/correo/teléfono; método de entrega y pago validados; dirección; dedicatoria máxima 200; estado `draft`, `received` o `cancelled`; subtotal, tarifa y total numéricos; marcas de tiempo. `total = subtotal + delivery_fee`; dirección requerida para delivery. | FK a usuario de Supabase Auth. Un pedido contiene líneas de pedido. |
| `order_items` | `id uuid` PK; `order_id uuid`; `product_id text`; `product_name` y `unit_price` como snapshot; cantidad de 1 a 10; fecha, horario y dedicatoria; `line_total` generado por la base; `created_at`. | FK a `orders` (`ON DELETE CASCADE`) y `products` (`ON DELETE RESTRICT`). |

Supabase Auth administra las identidades; no es una tabla que la interfaz
gestione directamente. La relación usuario → carrito/pedidos y producto →
carrito/líneas es de uno a muchos. Las líneas guardan nombre y precio del
momento de compra, pero la imagen se obtiene del catálogo actual mediante
`product_id`.

## 5. Flujo React–Supabase y CRUD

1. **Inicio y sesión:** `src/lib/supabase.js` crea el cliente; `src/services/store.js`
   recupera o crea la sesión anónima. La aplicación carga los productos desde
   `products`.
2. **Catálogo:** inicio, listado y detalle consultan precios, imágenes y stock
   en Supabase. El navegador no es la autoridad para fijar importes.
3. **Carrito:** las RPC `add_cart_item`, `set_cart_item_quantity` y
   `remove_cart_item` crean, actualizan y eliminan líneas del propietario. La
   vista consulta las líneas autorizadas y las hidrata con el catálogo.
4. **Checkout/pedido:** React valida los datos del formulario y llama a
   `create_order_from_cart`. El servidor vuelve a validar, verifica stock,
   calcula importes, crea `orders` y `order_items`, descuenta inventario y vacía
   el carrito dentro de una transacción.
5. **Historial:** `/pedidos` consulta los pedidos del propietario; un usuario
   autorizado puede leerlos en el panel. El propietario solo puede modificar
   datos permitidos mientras el pedido sea `draft`.
6. **Administración:** `/admin` protege las operaciones de catálogo; el
   usuario confirmó que probó creación, actualización y eliminación de
   productos. La interfaz lista pedidos y ofrece su eliminación, pero esta
   última operación no fue probada.

| Dato | Crear | Leer | Actualizar | Eliminar |
|---|---|---|---|---|
| Productos y precio | Administrador | Público y sesiones autenticadas | Administrador | Administrador; sujeto a FK |
| Stock | Administrador con cantidad real | Público y sesiones autenticadas | Administrador; el servidor lo descuenta al crear un pedido | Con el producto, sujeto a FK |
| Carrito | Propietario mediante RPC | Solo propietario | Propietario mediante RPC | Propietario mediante RPC |
| Pedido | Cliente mediante RPC transaccional | Propietario y administrador | Propietario, solo `draft` y campos permitidos | Administrador |
| Líneas de pedido | Servidor al crear el pedido | Propietario y administrador | No permitido directamente | En cascada al borrar el pedido |

El flujo de pago almacena un método elegido, pero no integra una pasarela de
pago real. Los pedidos creados empiezan como borradores; no se envía correo.

## 6. Seguridad, validación y errores

### Control de acceso

- RLS está habilitado en las cuatro tablas.
- `products`: lectura para público y sesiones autenticadas; escritura
  administrativa solamente.
- `cart_items`: lectura y operaciones limitadas a `auth.uid()`; la tienda usa
  RPC para las mutaciones.
- `orders`: el propietario y el administrador pueden leer; el propietario
  actualiza únicamente columnas permitidas y solo mientras `status = 'draft'`;
  solo administración puede eliminar.
- `order_items`: lectura según el acceso al pedido padre; no hay inserción ni
  actualización directa desde el navegador.
- La inserción de pedido y líneas no está concedida como CRUD directo: ocurre
  mediante la RPC transaccional.

### Regla prioritaria

No permitir lectura pública de pedidos ni líneas. Estos registros pueden
contener datos de contacto y entrega. La regla se aplica en Supabase con RLS y
`auth.uid()`, no solo ocultando botones en React.

### Validación y caso de error

- El cliente valida nombre, correo, teléfono, método de entrega y dirección.
- La RPC repite las validaciones en el servidor y controla cantidades, fecha,
  horario y dedicatoria.
- **Caso probado:** cuando el stock de un artículo es `NULL` o insuficiente, el
  servidor rechaza la creación del pedido; al fallar, la transacción no crea un
  pedido parcial y el carrito se conserva.
- El subtotal y total se calculan en servidor; el payload del cliente no es
  autoridad para establecer precios o totales.

### Riesgo identificado

La sesión anónima está ligada al navegador. Si el cliente borra los datos del
sitio o usa otro dispositivo, puede perder el acceso a su historial.
**Mitigación:** mantener RLS por propietario y, como mejora futura, permitir
vincular la sesión a una cuenta verificada para recuperar pedidos sin hacerlos
públicos.

## 7. Pruebas realizadas y resultados

### Automatizadas

| Comando | Resultado |
|---|---|
| `npm.cmd run lint` | Correcto, sin errores de ESLint. |
| `npm.cmd test` | 9 pruebas aprobadas, 0 fallidas. |
| `npm.cmd run build` | Correcto; Vite generó el build de producción. |

Las nueve pruebas cubren: conversión de productos con categoría/etiquetas
nulas; cálculo de totales; estructuras y cantidades fuera de rango; dedicatoria
como texto inerte; límites de cantidad/dedicatoria/fecha; fusión de claves
repetidas, límite de líneas e idempotencia; saneamiento del checkout e
hidratación desde el catálogo; exclusión de precio/total del payload del pedido;
y eliminación de caracteres de control sin convertir texto a HTML.

### Manuales y remotas

- El usuario confirmó que `/admin` carga, lista productos/pedidos y permite
  crear, editar y eliminar productos.
- `/pedidos` mostró el pedido del propietario tras reabrir la ruta en el mismo
  perfil de Chrome; no se transcriben identificadores ni datos personales.
- Dos sesiones anónimas probaron aislamiento de carrito: una sesión no pudo
  leer los datos de la otra. También se probó que una sesión no administrativa
  no puede escribir en el catálogo.
- Una consulta remota de solo lectura verificó RLS en las cuatro tablas,
  permisos y consistencia del pedido. En esa captura previa a las pruebas
  manuales de productos se observaron ocho productos (tres con stock
  confirmado, cinco sin confirmar), carrito vacío y un borrador con dos líneas;
  los totales coincidían. **Es una captura histórica, no un conteo posterior a
  los cambios manuales del catálogo.**
- El pedido no se eliminó ni se modificó durante la consulta remota de solo
  lectura. El usuario probó aparte las operaciones de producto desde el panel.

## 8. Pendientes y límites de la evidencia

- Confirmar visualmente en Chrome el diseño actualizado de cada línea del
  pedido: índice, imagen grande, tipo, nombre, precio y luego los datos del
  pedido. La implementación compila; la página final no estuvo compartida para
  inspección.
- Probar guardar una edición del pedido en borrador.
- Probar eliminación administrativa de un pedido, solo con autorización
  expresa; no se afirma que esta operación haya sido probada.
- Confirmar y registrar valores reales de inventario. Los productos con stock
  `NULL` siguen sin poder comprarse.
- No se desplegó la aplicación en Netlify, Vercel u otro hosting público.

Los nombres de archivo de las migraciones contienen fecha `2026-11-20`, aunque
la fecha de este informe es `2026-11-18`. El historial remoto fue verificado;
no se renombraron migraciones ya aplicadas. Revisar el historial antes de crear
migraciones futuras.

## 9. Protección antes de publicar en GitHub

`.env.local` está excluido por `.gitignore`; `.env.example` usa marcadores. No
se deben subir `.env` con valores reales, contraseñas, tokens ni claves
`secret`/`service_role`. El repositorio de destino es público: revisar siempre
los archivos preparados antes del commit.

El código contiene un identificador fijo de la cuenta administrativa. No es
una contraseña ni una clave y no se reproduce en este informe, pero sí es un
identificador de cuenta visible en el código público. Si las reglas de entrega
consideran sensibles también esos identificadores, debe revisarse el mecanismo
de autorización antes de publicar.

## 10. Archivos de referencia

- Modelo y matriz CRUD ampliados:
  [`INFORME-MODELO-CRUD.md`](./docs/supabase-integration/INFORME-MODELO-CRUD.md).
- Análisis ER/CRUD y correspondencia con la aplicación:
  [`ANALISIS.md`](./docs/supabase-integration/ANALISIS.md).
- Estado de cada operación:
  [`CHECKLIST.md`](./docs/supabase-integration/CHECKLIST.md).
- Configuración y comandos:
  [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).
