# Modelo de datos y matriz CRUD — Florilys

## Alcance

Este informe describe la tienda React/Vite conectada a Supabase Cloud según el
esquema y los flujos actuales. No incluye credenciales, identificadores de
cuentas, datos reales de clientes ni valores secretos.

## Modelo de entidades

```mermaid
erDiagram
    AUTH_USER ||--o{ CART_ITEM : posee
    AUTH_USER ||--o{ STORE_ORDER : realiza
    PRODUCT ||--o{ CART_ITEM : aparece_en
    PRODUCT ||--o{ ORDER_ITEM : se_congela_como
    STORE_ORDER ||--|{ ORDER_ITEM : contiene

    AUTH_USER {
        uuid id PK
    }
    PRODUCT {
        text id PK
        text name
        text type
        text category
        numeric price
        integer stock
        text color
        text image
        text description
        text_array tags
        boolean featured
        timestamptz created_at
        timestamptz updated_at
    }
    CART_ITEM {
        uuid id PK
        uuid user_id FK
        text product_id FK
        integer quantity
        date delivery_date
        text time_slot
        text dedication
        timestamptz created_at
        timestamptz updated_at
    }
    STORE_ORDER {
        uuid id PK
        uuid user_id FK
        text customer_name
        text customer_email
        text customer_phone
        text delivery_method
        text payment_method
        text address
        text order_dedication
        text status
        numeric subtotal
        numeric delivery_fee
        numeric total
        timestamptz created_at
        timestamptz updated_at
    }
    ORDER_ITEM {
        uuid id PK
        uuid order_id FK
        text product_id FK
        text product_name
        numeric unit_price
        integer quantity
        date delivery_date
        text time_slot
        text dedication
        numeric line_total
        timestamptz created_at
    }
```

`AUTH_USER` representa la identidad administrada por Supabase Auth; no es una
tabla que la tienda gestione directamente.

| Entidad | Campos, tipos y reglas principales |
|---|---|
| `products` | `id text` PK; `name`, `type`, `color`, `image` obligatorios; `category text` nullable; `price numeric(10,2) >= 0`; `stock integer >= 0` o `NULL` si no está confirmado; `description text`; `tags text[]`; `featured boolean`; fechas `timestamptz`. |
| `cart_items` | `id uuid` PK; `user_id uuid` FK a Auth; `product_id text` FK a producto; `quantity integer` de 1 a 10; `delivery_date date`; `time_slot` (`mañana`/`tarde`); `dedication` de hasta 150 caracteres; fechas de creación y actualización. Unicidad por propietario, producto, fecha y horario. |
| `orders` | `id uuid` PK; `user_id uuid` FK a Auth; nombre, correo y teléfono; recepción (`pickup`, `delivery`; `cod` solo en registros históricos); pago nuevo (`qr`, `card`, `transfer`; `cash` se conserva en registros históricos); dirección; dedicatoria de hasta 200 caracteres; estado (`draft`, `received`, `cancelled`); subtotal, tarifa y total `numeric`; fechas. La dirección es obligatoria para delivery y `total = subtotal + delivery_fee`. El QR de demostración no es escaneable ni procesa pagos; tarjeta no está conectada a una pasarela. Migración de métodos aplicada en Cloud. |
| `order_items` | `id uuid` PK; `order_id uuid` FK a pedido; `product_id text` FK a producto; nombre y precio unitario guardados como snapshot; cantidad de 1 a 10; fecha, horario y dedicatoria; `line_total` generado por la base; fecha de creación. |

### Relaciones y eliminación

- Un usuario de Auth puede tener varias líneas de carrito y varios pedidos.
- Un producto puede aparecer en varios carritos y líneas de pedido. Su borrado
  queda restringido si alguna de esas filas lo referencia.
- Un pedido contiene una o varias líneas. Borrar un pedido como administrador
  elimina sus líneas por `ON DELETE CASCADE`.
- La imagen no se duplica en `order_items`: la vista de pedidos la resuelve
  usando `product_id` y la imagen actual del catálogo. Si cambia la imagen del
  producto, también puede cambiar su representación en pedidos anteriores.

## Matriz CRUD y permisos

Roles:

- **Público:** visitantes y sesiones autenticadas pueden consultar el catálogo.
- **Cliente/propietario:** sesión anónima de Supabase asociada al registro.
- **Administrador:** cuenta autorizada por la aplicación y las políticas RLS.
- **Servidor/RPC:** función transaccional de Supabase; no es un permiso directo
  para el navegador.

| Dato | Crear | Leer | Actualizar | Eliminar |
|---|---|---|---|---|
| Productos (`products`) | Administrador | Público y sesiones autenticadas | Administrador | Administrador; restringido si hay referencias |
| Precio y stock del producto | Administrador | Público y sesiones autenticadas | Administrador; el servidor descuenta stock al crear un pedido | Junto con el producto, sujeto a las referencias |
| Carrito (`cart_items`) | Propietario mediante RPC | Solo propietario | Solo propietario mediante RPC | Solo propietario mediante RPC |
| Pedido (`orders`) | Propietario mediante `create_order_from_cart`; el servidor valida y calcula | Propietario y administrador | Propietario solo mientras está `draft`, limitado a datos de contacto y entrega | Administrador |
| Líneas (`order_items`) | Servidor, atómicamente al crear el pedido | Propietario del pedido y administrador | No permitido directamente | En cascada al borrar el pedido como administrador |

El cliente no inserta pedidos ni líneas directamente. La función de creación
valida inventario y datos, calcula precios/totales, crea pedido y líneas, ajusta
stock y vacía el carrito en una transacción.

## Regla de seguridad prioritaria

**RLS debe restringir pedidos y líneas al propietario (`auth.uid()`) o a la
cuenta administrativa autorizada.** Solo el propietario puede modificar los
campos permitidos mientras el pedido siga en borrador; ni el cliente puede
alterar totales/estado ni una sesión pública puede consultar pedidos.

Es prioritaria porque los pedidos contienen datos de contacto y entrega. La
política se aplica en Supabase, no depende de ocultar botones en React, por lo
que protege también frente a solicitudes directas a la API.

## Riesgo y mitigación

**Riesgo:** los pedidos de clientes quedan ligados a una sesión anónima del
navegador. Si la persona borra los datos del navegador o cambia de dispositivo,
puede perder el acceso a su historial.

**Mitigación:** mantener las políticas de propietario y no exponer pedidos por
su identificador solamente; para recuperar el historial entre dispositivos,
implementar inicio de sesión o vinculación de la sesión a una cuenta verificada.
Hasta entonces, informar que el historial depende del mismo navegador/perfil.

## Evidencia técnica segura

- Esquema, restricciones, funciones y RLS:
  `supabase/migrations/20261120120000_storefront_schema.sql`.
- Flujos de Auth, catálogo, carrito y pedidos: `src/services/store.js`.
- Formularios administrativos: `src/pages/AdminPage.jsx`.
- Historial y edición de borradores del cliente: `src/pages/MyOrdersPage.jsx`.

La matriz describe las políticas y flujos implementados; no publica
credenciales, datos personales ni identificadores de cuentas.
