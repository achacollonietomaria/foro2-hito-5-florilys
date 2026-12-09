# Integración Supabase desde ER/CRUD

## Progreso

- [x] Revisar el proyecto y validar el PDF. Proyecto React/Vite y PDF de 12
  páginas inspeccionados; revisión visual de pp. 4–6.
- [x] Documentar el modelo y su correspondencia con la aplicación. Evidencia:
  [`ANALISIS.md`](./ANALISIS.md).
- [x] Crear o identificar el proyecto remoto y enlazarlo mediante CLI. Se
  reutilizó `eavbhfjtulosusngihhp` (`production`); no se creó otro proyecto.
- [x] Crear, aplicar y verificar migraciones y permisos básicos. Migraciones
  `20261120120000`, `20261120130000` y `20261120140000` aplicadas y registradas;
  RLS/grants mínimos verificados y escritura anónima al catálogo denegada.
- [x] Aplicar y verificar `20261208170000_separate_delivery_and_payment.sql`.
  Preserva pedidos históricos `cod`, rechaza esa modalidad para pedidos nuevos
  y recalcula tarifa/total en el servidor al cambiar la modalidad de un borrador.
  Su registro remoto se confirmó.
- [x] Aplicar `20261209110000_add_card_payment_and_remove_cash_for_new_orders.sql`.
  Añade `card`, bloquea `cash` en pedidos nuevos y conserva pagos históricos.
  Su registro, constraint, trigger y validación RPC se verificaron en Cloud.
- [x] Verificar acceso administrativo positivo desde `/admin`. El usuario
  confirmó que carga el panel, ve productos/pedidos y pudo crear, editar y
  eliminar un producto.
- [x] Configurar el SDK y las variables de entorno. Cliente Vite, Auth anónimo
  y variables locales activos; `.env.local` está ignorado.
- [ ] Integrar y comprobar cada operación CRUD requerida. Carrito CRUD completo;
  las operaciones de catálogo y pedidos se detallan abajo.
- [ ] Verificar persistencia, permisos y funcionamiento del proyecto. Catálogo
  y carrito funcionan; persistencia del carrito tras recargar, aislamiento entre
  dos sesiones anónimas y rechazo seguro por inventario desconocido comprobados.
  El pedido aparece para el propietario tras recargar y el usuario confirmó que
  también aparece en el panel. La nueva vista de las líneas y su imagen se
  verificaron desde el navegador local.
- [x] Documentar la ejecución y los pendientes. Evidencia: este archivo,
  [`ANALISIS.md`](./ANALISIS.md),
  [`INFORME-MODELO-CRUD.md`](./INFORME-MODELO-CRUD.md) y
  [`SUPABASE_SETUP.md`](../../SUPABASE_SETUP.md).

## Operaciones CRUD requeridas por el PDF

`[x]` indica comprobación funcional; una interfaz implementada sin sesión
autorizada para probarla sigue como `[ ]`.

### Catálogo de Productos

- [x] Crear — Administrador. Operación realizada y confirmada por el usuario
  desde el panel autorizado.
- [x] Leer — Todos. Catálogo Cloud con 8 productos; lectura pública comprobada
  en la aplicación y con una sesión anónima.
- [x] Actualizar — Administrador. Operación realizada y confirmada por el
  usuario desde el panel autorizado.
- [x] Eliminar — Administrador. Operación realizada y confirmada por el
  usuario; las FK siguen protegiendo productos referenciados por carritos o
  pedidos.

### Precio y Stock (atributos de Producto)

- [ ] Crear — Administrador. Campo disponible en el formulario administrativo;
  no se registró inventario inventado.
- [x] Leer — Todos. Precio cargado desde Cloud; stock desconocido se muestra
  como “Disponibilidad por confirmar”.
- [ ] Actualizar — Administrador / Sistema. Hay productos con `updated_at`
  posterior a su creación y tres con stock registrado; falta confirmar desde la
  interfaz que los cambios fueron guardados por la cuenta autorizada.
- [ ] Eliminar — Administrador. Forma parte del borrado de Producto y conserva
  la restricción de historial.

### Carrito de Compras / CarritoItem

- [x] Crear — Cliente / Anónimo. RPC remoto desde el flujo de tienda.
- [x] Leer — Propietario de la sesión. Lectura desde Cloud; otra sesión
  anónima no puede ver el ítem.
- [x] Actualizar — Cliente / Anónimo. Cantidad cambiada desde el carrito y
  verificada en Cloud.
- [x] Eliminar — Cliente / Anónimo. Eliminación remota comprobada; se limpiaron
  los registros de prueba.

### Datos de Pedido

- [x] Crear — Cliente. RPC atómico implementado con validación de datos,
  precio/totales calculados en servidor y decremento de stock. Prueba real
  autorizada: un Amanecer, subtotal Bs. 90 + delivery Bs. 20 = total Bs. 110;
  respuesta de la SPA e importes persistidos coinciden. El stock pasó de 1 a 0.
  Pedido de prueba: `036b59f4-2cf4-4bb8-a213-a14882643cfd` (permanece en Cloud).
- [x] Leer — Propietario. Tras volver a abrir `/pedidos` en el mismo perfil de
  Chrome, el pedido y sus 2 líneas aparecieron desde Supabase.
- [x] Leer — Administrador. El usuario confirmó que el pedido aparece en el
  panel autorizado.
- [ ] Actualizar — Cliente (Borrador). Edición limitada a campos de entrega y
  contacto; existe un pedido `draft`, pero falta probar la actualización desde
  la sesión propietaria.
- [ ] Eliminar — Administrador. Interfaz implementada; falta sesión
  administradora. El pedido existente se conserva y no se borrará sin
  autorización explícita.

## Estado remoto, pruebas y siguiente acción

La retroalimentación docente se incorporó en el cliente: recepción permite
retiro o delivery tanto en el checkout como al editar pedidos. “Contra entrega”
ya no es opción para pedidos nuevos; los históricos conservan sus datos.
El pago ofrece QR simulado, tarjeta y transferencia. El QR no es escaneable ni
procesa transacciones; tarjeta tampoco está conectada a una pasarela. La
migración para aceptar tarjeta y bloquear pagos `cash` nuevos se aplicó y
verificó en Cloud. En el resumen,
envío y total quedan pendientes hasta elegir recepción; retiro cuesta Bs. 0 y
delivery Bs. 20. El filtro se rotula “Precio: menor a mayor”. Las pruebas
unitarias cubren estos cálculos, pero no equivalen a una compra real contra
Supabase.

Una lectura remota previa encontró pedidos históricos con modalidad `cod`;
no se modificaron. La migración conserva su valor histórico para que sigan
leyéndose.

El pedido de prueba se creó el 2026-12-08 usando el flujo de checkout local
conectado a Cloud. El resumen no mostró tarifa ni total hasta seleccionar
delivery; después mostró Bs. 20 de envío y Bs. 110. El servidor guardó un
borrador con una línea a Bs. 90, subtotal Bs. 90, tarifa Bs. 20 y total Bs. 110.
La consulta de solo lectura posterior confirmó stock 0 para Amanecer (era 1
antes de la prueba). El pedido y el descuento de inventario se mantienen; no se
eliminaron ni restauraron.

- Corrección de la interfaz administrativa: al pulsar **Editar** ahora se
  desplaza el formulario a la vista; las categorías `NULL` se normalizan para
  permitir guardar y los errores de conversión se muestran como aviso.
  `npm.cmd run lint`, `npm.cmd test` (9 pruebas) y `npm.cmd run build` pasan.
  Esto verifica la interfaz compilada, no sustituye la prueba CRUD con la cuenta
  administradora autorizada.
- Auth anónimo habilitado mediante `supabase config push`; `config diff --remote`
  quedó sin diferencias no intencionadas.
- Migraciones aplicadas: `20261120120000_storefront_schema.sql`,
  `20261120130000_grant_storefront_access.sql` y
  `20261120140000_enforce_cart_line_limit.sql`. Las dos últimas corrigen los
  grants mínimos y refuerzan el límite de líneas en servidor; el historial
  remoto coincide.
- Conteo remoto de solo lectura posterior a la actualización de inventario:
  `products`: 8 filas, las 8 con stock 10 y ninguna con stock desconocido;
  `cart_items`: 2; `orders`: 6; `order_items`: 9. No se leyeron datos
  personales. RLS está habilitado en las cuatro tablas.
- Dos sesiones anónimas verificaron creación, lectura, actualización, aislamiento
  y denegación de escritura al catálogo. La aplicación también verificó el CRUD
  del carrito y su persistencia después de cargar de nuevo.
- `npm.cmd run lint`, `npm.cmd test` (14 pruebas) y `npm.cmd run build` pasan
  con los cambios locales de recepción/pago. No se instaló ni usó Docker.
- El 2026-12-09, a solicitud de la usuaria, se fijó el stock remoto de los ocho
  productos en 10 y se verificó cada fila. No se comprobó físicamente el
  inventario: confirmar que existen esas unidades antes de aceptar ventas.
- La prueba end-to-end de total, línea y decremento de stock quedó completada.
  La revisión visual manual del checkout cubrió modalidad pendiente y delivery;
  el cálculo de retiro está cubierto por pruebas unitarias.

**Siguiente acción para retomar:** probar la edición de borrador desde la sesión
propietaria. La vista y la imagen del pedido se confirmaron en `/pedidos`. No
borrar pedidos sin autorización. Verificar físicamente las 10 unidades
asignadas a cada producto antes de aceptar ventas. No compartir contraseñas ni
guardar credenciales en el repositorio.
