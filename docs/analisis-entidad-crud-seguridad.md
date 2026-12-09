# Análisis de entidad, operaciones CRUD y seguridad — Florilys

## 1. Descripción breve del sistema

Florilys es una SPA de florería que presenta un catálogo de ramos, páginas informativas y un formulario de contacto.
El visitante puede consultar productos, agregarlos al carrito, cambiar cantidades y completar una pantalla de entrega y pago.
El catálogo está definido en archivos del frontend; el carrito y parte del checkout se conservan en `localStorage`.
No se identifican una base de datos, un backend, autenticación ni un proceso real de recepción o pago de pedidos.

## 2. Entidad principal: Producto floral

Se selecciona **Producto floral (ramo)** porque el catálogo constituye el contenido comercial central y sus productos se consultan en inicio, catálogo y detalle, además de ser los elementos del carrito. La pantalla de confirmación no crea una entidad de pedido persistente: actualmente solo vacía el estado local y muestra un mensaje.

Los tipos de JavaScript que no están declarados mediante un esquema o interfaz se describen como inferidos a partir de los datos de ejemplo. La obligatoriedad no está validada formalmente: todos los campos aparecen en los ocho objetos estáticos revisados.

| Campo | Tipo de dato | Descripción | Obligatorio | Sensible |
|---|---|---|---|---|
| `id` | Cadena (inferido) | Identificador usado para localizar el ramo en el catálogo. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `name` | Cadena (inferido) | Nombre comercial del ramo. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `type` | Cadena (inferido) | Tipo o estilo descriptivo del arreglo. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `price` | Número (inferido) | Precio expresado y mostrado en bolivianos. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `color` | Cadena (inferido) | Categoría de color usada, entre otras cosas, por el filtro. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `image` | Cadena (inferido) | Nombre/ruta del recurso gráfico del producto. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `description` | Cadena (inferido) | Descripción comercial del arreglo. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |
| `tags` | Arreglo de cadenas (inferido) | Etiquetas de flores, colores o características del ramo. | No especificado; presente en todos los mocks. | No; dato de catálogo público. |

```mermaid
classDiagram
  class ProductoFloral {
    +string id
    +string name
    +string type
    +number price
    +string color
    +string image
    +string description
    +string[] tags
  }
```

**Fuente:** [src/data/products.js](../src/data/products.js#L1) contiene el arreglo y los ocho productos ([ejemplos y campos](../src/data/products.js#L2)). La presentación en catálogo y detalle está en [src/pages/ProductsPage.jsx](../src/pages/ProductsPage.jsx#L14) y [src/AppRoot.jsx](../src/AppRoot.jsx#L99).

## 3. Matriz CRUD y permisos

No hay roles ni autenticación implementados. En la matriz, **Visitante/cliente** y **Personal autorizado** son roles propuestos para un futuro sistema con backend; no describen controles existentes. Los permisos de datos personales se restringen al cliente titular y al personal que necesite procesar el pedido.

| Entidad o dato | Crear | Leer | Actualizar | Eliminar |
|---|---|---|---|---|
| Producto del catálogo | Personal autorizado (propuesta) | Visitante/cliente (lectura pública) | Personal autorizado (propuesta) | Personal autorizado (propuesta) |
| Elementos del carrito | Visitante/cliente en su navegador (local, sin autenticación) | Visitante/cliente en su navegador (local) | Visitante/cliente en su navegador (local) | Visitante/cliente en su navegador (local) |
| Datos de entrega y preferencias del checkout | Cliente titular (propuesta; formulario local hoy) | Cliente titular; personal autorizado solo para atender el pedido (propuesta) | Cliente titular antes de confirmar (propuesta; campos locales hoy) | Cliente titular para borrar su borrador; personal autorizado según retención (propuesta) |
| Datos de contacto y mensaje | Visitante (formulario simulado hoy) | Personal autorizado (si se implementa recepción; propuesta) | Visitante antes del envío o personal autorizado (propuesta) | Personal autorizado conforme a retención (propuesta) |

### Estado observado de las operaciones

- **Productos:** lectura de datos estáticos e interacción de catálogo implementadas; no hay creación, actualización ni eliminación de productos desde la interfaz.
- **Carrito:** añadir, cambiar cantidad y eliminar funcionan en el estado React local; el estado serializado se conserva en `localStorage`. No existe control de autorización, sincronización entre dispositivos ni registro de compra.
- **Checkout:** el método, dirección y dedicatoria se guardan en el estado local y en `localStorage`. Nombre, correo y teléfono son campos del formulario, pero no se envían ni se guardan mediante el código examinado. Al confirmar, el evento evita el envío HTML, limpia carrito y checkout y muestra un aviso; por tanto, no crea ni transmite un pedido.
- **Contacto:** el formulario valida campos requeridos en el navegador, se restablece y muestra un aviso; no se observa envío a un servicio ni almacenamiento de mensajes.
- **Permisos:** no hay autenticación ni autorización efectiva en el frontend o backend identificable. Ocultar controles o validar formularios en React no sustituye una autorización del servidor.

**Referencias:** [src/AppRoot.jsx](../src/AppRoot.jsx#L57) inicializa carrito y checkout; [src/AppRoot.jsx](../src/AppRoot.jsx#L73) persiste ambos estados; [src/pages/CartPage.jsx](../src/pages/CartPage.jsx#L17) calcula importes desde el carrito y [src/pages/CartPage.jsx](../src/pages/CartPage.jsx#L24) limpia los estados al confirmar. [src/pages/ContactPage.jsx](../src/pages/ContactPage.jsx#L8) restablece el formulario y muestra una confirmación local.

## 4. Regla de seguridad indispensable

**Regla:** los datos personales del checkout deben tratarse como datos privados, minimizarse y no considerarse protegidos por estar en el estado de React o en `localStorage`; cualquier pedido real debe validarse y autorizarse en el servidor.

1. **Por qué es indispensable.** El checkout solicita nombre, correo, teléfono y, condicionalmente, dirección. También permite guardar una dedicatoria y preferencias de entrega. Parte de esta información puede identificar al cliente o revelar datos privados. `localStorage` es persistente en el navegador y no proporciona control de acceso por usuario; JavaScript del mismo origen puede leerlo.
2. **Código relacionado.** Las claves de persistencia y las funciones de lectura/escritura están en [src/AppRoot.jsx](../src/AppRoot.jsx#L15) y [src/AppRoot.jsx](../src/AppRoot.jsx#L47); los efectos persisten carrito y checkout en [src/AppRoot.jsx](../src/AppRoot.jsx#L73). Los campos de entrega y dedicatoria actualizan el estado de checkout en [src/pages/CartPage.jsx](../src/pages/CartPage.jsx#L39) y [src/pages/CartPage.jsx](../src/pages/CartPage.jsx#L40). El detalle también añade dedicatoria, fecha y horario al carrito ([src/pages/ProductDetailPage.jsx](../src/pages/ProductDetailPage.jsx#L17)).
3. **Estado actual.** **No puede verificarse un control de privacidad o autorización por usuario**, porque no hay backend, identidad autenticada ni roles. Sí se verifica la persistencia local de `checkout` y el carrito. La dirección y dedicatoria pueden quedar guardadas en el navegador; nombre, correo y teléfono no se incorporan al objeto persistido por el flujo examinado. No se demuestra una explotación ni una vulnerabilidad XSS en el proyecto: la exposición es un **riesgo potencial** ante acceso al perfil/navegador o ejecución de JavaScript del mismo origen.
4. **Implementación recomendada con backend.** Enviar un pedido por HTTPS a un servicio que valide los campos, la fecha, el método de entrega y el identificador/cantidad de producto; calcular precios y totales con datos del catálogo del servidor; vincular la lectura y modificación del pedido a su propietario autenticado y permitir al personal únicamente el acceso necesario. No guardar datos personales en `localStorage` salvo una necesidad justificada, con minimización y expiración explícita; no almacenar credenciales ni datos de pago allí. La interfaz React no debe ser la autoridad para conceder permisos ni confirmar una transacción.

## 5. Duda técnica específica y respuesta

**Pregunta:** ¿Es seguro conservar la dirección de entrega y la dedicatoria en `localStorage` para reanudar el checkout, si no existe autenticación ni separación de datos por usuario?

**Respuesta y hallazgo:** No debe considerarse seguro para información privada. El código actual actualiza `checkout.address` y `checkout.dedication` desde los campos y persiste el objeto completo en la clave `florilys_checkout`; por otro lado, la dedicatoria, fecha y horario del detalle forman parte del elemento guardado en el carrito. En un perfil de navegador compartido esos valores sobreviven a la recarga y pueden ser consultados por quien tenga acceso a ese perfil; scripts ejecutados en el mismo origen también pueden leer `localStorage`. No hay evidencia en el código analizado para afirmar que un tercero ya haya accedido a ellos, así que se clasifica como **riesgo potencial de exposición**, no como acceso indebido confirmado.

Además, la confirmación del pedido no transmite datos: [src/pages/CartPage.jsx](../src/pages/CartPage.jsx#L24) solo limpia el estado local. Por tanto, la pantalla no establece una operación real de compra ni permite confirmar que el pedido llegó a la florería.

**Recomendación concreta:** evitar persistir dirección y dedicatoria cuando no sean imprescindibles; si se mantiene un borrador, informar al usuario, limitar su retención y ofrecer borrado. Para completar pedidos, transmitir los datos mínimos a un backend con transporte seguro, autorización por propietario y controles de acceso; el servidor debe validar los datos y determinar los precios vigentes. La validación HTML del formulario no reemplaza estos controles.

## 6. Conclusión

La aplicación implementa una experiencia de catálogo y carrito enteramente cliente, no un sistema transaccional respaldado por servidor. La principal necesidad de seguridad es definir y aplicar privacidad y control de acceso al incorporar pedidos reales: el navegador no debe ser el almacenamiento confiable de datos personales ni la autoridad de permisos, cantidades o precios. Antes de producción se recomienda añadir un backend con validación, autorización por propietario, minimización y retención definida para los datos del cliente, y una recepción verificable del pedido. Los roles descritos en este documento son propuestas, no funcionalidades existentes.
