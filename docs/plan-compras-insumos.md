# Plan de implementación — Compras de insumos y proveedores

> Estado: **propuesta para revisión**. No incluye implementación.
> Alcance: nuevo módulo dentro de `reservas-turnos`, multi-tenant, integrado al dashboard profesional.

---

## 1. Objetivo

Dar al negocio una cadena de compras trazable, desde la necesidad de insumo hasta el pago al proveedor:

1. Mantener un catálogo de **proveedores** y otro de **insumos** con stock mínimo.
2. Detectar faltantes y generar **órdenes de compra (OC)**.
3. Aprobar y enviar la OC al proveedor.
4. Registrar **recepciones parciales o totales** y actualizar stock.
5. Registrar **facturas de proveedor** y **pagos**, controlando vencimientos.
6. Ver indicadores: gasto por proveedor/categoría, órdenes abiertas, stock crítico y cuentas por pagar.

### Resultado esperado

- Se elimina el seguimiento por planilla/WhatsApp.
- Todo movimiento de stock queda auditado y asociado a una recepción.
- Se puede responder: *qué compramos, a quién, a qué costo, cuánto llegó, qué falta y cuánto debemos*.

---

## 2. Decisiones de diseño alineadas al repo

| Tema | Decisión | Motivo |
|------|----------|--------|
| Multi-tenant | Toda tabla lleva `business_id` y toda query lo filtra | Igual que `services` y `appointments` |
| Autorización | `jwtAuth` + `requireRole('professional', 'admin')`; el negocio se resuelve con `getBusinessByOwnerId(req.user.id)` | Patrón actual de `services.controller.js` |
| Dinero | Enteros en centavos (`*_cents`) y `currency` ISO de 3 letras | Ya se usa `price_cents` |
| Cantidades | `numeric(12,3)` | Permite kg, litros y fracciones |
| Stock | `supplies.current_stock` denormalizado, actualizado **solo** por funciones SQL | Evita desincronización y carreras |
| Transacciones | Recepciones, numeración y pagos vía `supabaseAdmin.rpc(...)` | El cliente JS de Supabase no ofrece transacciones multi-statement |
| Validación | Zod en backend (autoritativo) + espejo en frontend para UX | Patrón de `utils/validators.js` |
| UI | Reutilizar `PageHeader`, `StatCard`, `EmptyState`, `ResponsiveModal`, `ConfirmDialog`, `toast` | Ya existen y son responsive |
| Código | Nombres de tablas/campos en inglés, textos de UI en español | Consistencia con el resto |
| Borrado | Proveedores e insumos con historial se desactivan (`is_active = false`) | No romper órdenes/facturas históricas |
| Roles | v1 solo dueño del negocio (`professional`/`admin`) | No hay roles granulares hoy |

---

## 3. Flujo funcional y estados

```
                 ┌──────────┐
                 │  draft   │  editable, sin número definitivo
                 └────┬─────┘
          aprobar     │      cancelar
                 ┌────▼─────┐ ──────────────► cancelled
                 │ approved │  (solo si no hay recepciones)
                 └────┬─────┘
            enviar    │
                 ┌────▼─────┐
                 │   sent   │
                 └────┬─────┘
       recepción      │
       parcial        │
                 ┌────▼───────────────┐
                 │ partially_received │
                 └────┬───────────────┘
       recepción      │  completa todas las líneas
       total          │
                 ┌────▼─────┐
                 │ received │
                 └──────────┘
```

### Reglas de transición

| Acción | Desde | Hacia | Condiciones |
|--------|-------|-------|-------------|
| Guardar borrador | — | `draft` | Al menos 1 ítem; cantidades > 0 |
| Aprobar | `draft` | `approved` | Totales calculados en servidor; umbral de aprobación si aplica |
| Enviar | `approved` | `sent` | Proveedor activo; registra `sent_at` |
| Recibir | `approved`, `sent`, `partially_received` | `partially_received` o `received` | Cantidad recibida ≤ pendiente; puede haber varias recepciones |
| Cancelar | `draft`, `approved`, `sent` | `cancelled` | **Solo si no existe ninguna recepción**; si ya hubo recepción, exigir devolución/ajuste |
| Volver a borrador | `approved` | `draft` | Solo si no fue enviada (opcional, fase 2) |

- Una OC `received` es inmutable salvo notas.
- Cada transición se registra en `purchase_order_events` (auditoría).
- El estado **no se edita a mano**: siempre por endpoints de acción.

### Reglas de negocio clave

1. **Totales calculados en el servidor** a partir de los ítems. El cliente nunca envía `subtotal`/`total` como verdad.
2. **Snapshot de ítem**: se copian `description`, `unit` y costo al crear la OC. Si luego cambia el catálogo, la OC histórica no se altera.
3. **Pendiente por línea** = `quantity - received_quantity`, actualizado solo por la RPC de recepción.
4. **Costo real**: la recepción puede informar un `unit_cost_cents` distinto al de la OC. Se guarda en `goods_receipt_items` y se actualiza `supplies.last_cost_cents` con el último costo recibido.
5. **Stock** = suma de `stock_movements.quantity` (con signo). `current_stock` es caché de esa suma.
6. **Alerta de stock**: `current_stock <= min_stock` (incluye stock 0).
7. **Proveedor con OC/facturas** no se elimina: se desactiva.
8. **Aislamiento**: un usuario nunca puede leer ni escribir datos de otro `business_id`, aunque conozca un UUID.
9. **Numeración**: `OC-YYYY-0001`, `REC-YYYY-0001`, `FAC-YYYY-0001`, única por negocio y año.
10. **Moneda**: la OC define su moneda; por defecto la del negocio. No se convierten monedas en v1.

---

## 4. Modelo de datos

Migración única propuesta: `backend/database/migration_purchasing.sql` (aditiva, `IF NOT EXISTS`, ejecutable después de las migraciones actuales).

### 4.1 `suppliers`

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | uuid PK | `gen_random_uuid()` |
| `business_id` | uuid | FK `businesses(id)` on delete cascade |
| `name` | text | obligatorio |
| `contact_name` | text | |
| `email` | text | |
| `phone` | text | |
| `tax_id` | text | CUIT/RUT/RFC |
| `address` | text | |
| `payment_terms_days` | int | default 0, check ≥ 0 |
| `notes` | text | |
| `is_active` | boolean | default true |
| `created_at` / `updated_at` | timestamptz | default now() |

Índices: `(business_id, is_active)`, `lower(name)`; único parcial `(business_id, tax_id) WHERE tax_id IS NOT NULL`.

### 4.2 `supply_categories`

`id`, `business_id`, `name`, `is_active`, timestamps. Único `(business_id, name)`.

### 4.3 `supplies`

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | uuid PK | |
| `business_id` | uuid | FK cascade |
| `category_id` | uuid | FK `supply_categories` on delete set null |
| `sku` | text | opcional |
| `name` | text | obligatorio |
| `unit` | text | `unidad`, `caja`, `pack`, `kg`, `g`, `litro`, `ml`, `metro`, `par`, `rollo`, `bolsa` |
| `current_stock` | numeric(12,3) | default 0 |
| `min_stock` | numeric(12,3) | default 0, check ≥ 0 |
| `last_cost_cents` | int | default 0, check ≥ 0 |
| `is_active` | boolean | default true |
| timestamps | | |

Índices: `(business_id, is_active)`, `(business_id, category_id)`; único parcial `(business_id, sku) WHERE sku IS NOT NULL`.

> v1 no convierte unidades (no compra “caja” y consume “unidad”). Si se necesita, fase 5 con `pack_size`.

### 4.4 `purchase_orders`

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | uuid PK | |
| `business_id` | uuid | FK cascade |
| `supplier_id` | uuid | FK `suppliers` on delete restrict |
| `number` | text | único `(business_id, number)` |
| `status` | text | check: `draft`, `approved`, `sent`, `partially_received`, `received`, `cancelled` |
| `issue_date` | date | default current_date |
| `expected_date` | date | |
| `currency` | char(3) | |
| `subtotal_cents` | int | default 0 |
| `tax_cents` | int | default 0 |
| `total_cents` | int | default 0 |
| `notes` | text | |
| `created_by` | uuid | FK users |
| `approved_by` / `approved_at` | uuid / timestamptz | |
| `sent_at` | timestamptz | |
| `received_at` | timestamptz | al completar |
| `cancelled_at` / `cancel_reason` | timestamptz / text | |
| timestamps | | |

Índices: `(business_id, status)`, `(business_id, supplier_id)`, `(business_id, expected_date)`.

### 4.5 `purchase_order_items`

`id`, `purchase_order_id` (FK cascade), `supply_id` (FK restrict), `description` (snapshot), `unit` (snapshot), `quantity` numeric(12,3) > 0, `unit_cost_cents` int ≥ 0, `tax_rate` numeric(5,2) 0–100, `line_subtotal_cents`, `line_tax_cents`, `line_total_cents`, `received_quantity` numeric(12,3) default 0 (check ≥ 0), `position` int.

### 4.6 `goods_receipts` y `goods_receipt_items`

`goods_receipts`: `id`, `business_id`, `purchase_order_id` (restrict), `number`, `received_by`, `received_at`, `notes`, timestamps. Único `(business_id, number)`.

`goods_receipt_items`: `id`, `receipt_id` (cascade), `purchase_order_item_id` (restrict), `quantity` > 0, `unit_cost_cents` ≥ 0, `notes`.

### 4.7 `stock_movements`

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | uuid PK | |
| `business_id` | uuid | FK cascade |
| `supply_id` | uuid | FK restrict |
| `type` | text | `purchase_in`, `consumption`, `adjustment`, `return`, `loss` |
| `quantity` | numeric(12,3) | **con signo**; no puede ser 0 |
| `unit_cost_cents` | int | |
| `reference_type` | text | `goods_receipt`, `manual_adjustment` |
| `reference_id` | uuid | |
| `reason` | text | |
| `created_by` | uuid | |
| `created_at` | timestamptz | |

Índice: `(business_id, supply_id, created_at desc)`.

### 4.8 `purchase_order_events` (auditoría)

`id`, `purchase_order_id` (cascade), `from_status`, `to_status`, `action`, `user_id`, `metadata` jsonb, `created_at`.

### 4.9 Fase 4: `supplier_invoices` y `supplier_payments`

`supplier_invoices`: `id`, `business_id`, `supplier_id`, `purchase_order_id` (nullable), `number`, `invoice_date`, `due_date`, `currency`, `subtotal_cents`, `tax_cents`, `total_cents`, `paid_cents` default 0, `status` (`pending`, `partial`, `paid`, `overdue`, `void`), `attachment_url`, `notes`, timestamps. Único `(business_id, supplier_id, number)`.

`supplier_payments`: `id`, `business_id`, `invoice_id` (cascade), `amount_cents` > 0, `paid_at`, `method`, `reference`, `created_by`, `created_at`.

### 4.10 `purchasing_settings`

`business_id` PK, `approval_threshold_cents` (0 = sin aprobación), `default_currency`, `low_stock_alerts` bool, timestamps.

---

## 5. Funciones SQL transaccionales (críticas)

Archivo: `backend/database/migration_purchasing_functions.sql`.

### 5.1 `purchasing_next_number(p_business_id uuid, p_kind text)`

Tabla auxiliar `purchasing_counters(business_id, kind, year, last_value)` con PK compuesta. Incremento atómico con `INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING`. Devuelve `OC-2026-0001`, `REC-2026-0001`, `FAC-2026-0001`.

### 5.2 `receive_purchase_order(p_order_id uuid, p_user_id uuid, p_items jsonb, p_notes text)`

Hace, en una sola transacción:

1. `SELECT ... FOR UPDATE` de la OC y valida `business_id`, estado permitido y que el usuario pertenezca al negocio.
2. Genera número de recepción.
3. Inserta `goods_receipts` y `goods_receipt_items`.
4. Valida por línea: `0 < quantity <= quantity - received_quantity`.
5. Actualiza `purchase_order_items.received_quantity`.
6. Inserta `stock_movements` (`purchase_in`, cantidad positiva).
7. Actualiza `supplies.current_stock += quantity` y `last_cost_cents`.
8. Recalcula estado de la OC (`partially_received` / `received`, `received_at`).
9. Inserta evento de auditoría.
10. Devuelve el `receipt_id`.

Si cualquier validación falla, no se modifica nada.

### 5.3 `adjust_stock(p_supply_id uuid, p_user_id uuid, p_quantity numeric, p_reason text)`

Ajuste manual (conteo, merma, consumo). Inserta movimiento firmado y actualiza stock. Cantidad ≠ 0; razón obligatoria.

### 5.4 `register_supplier_payment(...)` (fase 4)

Inserta pago, actualiza `paid_cents` y recalcula estado de la factura de forma atómica.

> **Por qué RPC y no lógica en Node:** con `supabase-js` cada `insert`/`update` es una llamada independiente. Si falla la mitad, queda stock inconsistente. La función SQL garantiza atomicidad y bloqueo de fila.

---

## 6. API REST

Prefijo nuevo: `/api/purchasing`. Todas las rutas con `jwtAuth` + `requireRole('professional', 'admin')` salvo indicación.

### 6.1 Proveedores

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/purchasing/suppliers` | Lista con búsqueda `q`, `isActive`, paginación |
| POST | `/api/purchasing/suppliers` | Crear |
| GET | `/api/purchasing/suppliers/:id` | Detalle + historial de OC/facturas |
| PUT | `/api/purchasing/suppliers/:id` | Editar |
| DELETE | `/api/purchasing/suppliers/:id` | Desactivar (soft delete) |

### 6.2 Insumos y stock

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/purchasing/supplies` | Catálogo con `q`, `categoryId`, `lowStock`, `isActive` |
| POST | `/api/purchasing/supplies` | Crear |
| GET | `/api/purchasing/supplies/:id` | Detalle + movimientos |
| PUT | `/api/purchasing/supplies/:id` | Editar |
| DELETE | `/api/purchasing/supplies/:id` | Desactivar |
| GET | `/api/purchasing/supplies/alerts` | Insumos con `current_stock <= min_stock` |
| POST | `/api/purchasing/supplies/:id/adjustments` | Ajuste manual de stock vía RPC |
| GET | `/api/purchasing/stock-movements` | Movimientos filtrables por insumo/fecha/tipo |

### 6.3 Órdenes de compra

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/purchasing/orders` | Filtros: `status`, `supplierId`, `from`, `to`, `q` |
| POST | `/api/purchasing/orders` | Crear borrador con ítems |
| GET | `/api/purchasing/orders/:id` | Detalle + ítems + recepciones + eventos |
| PUT | `/api/purchasing/orders/:id` | Editar solo en `draft` |
| POST | `/api/purchasing/orders/:id/approve` | Aprobar |
| POST | `/api/purchasing/orders/:id/send` | Marcar enviada |
| POST | `/api/purchasing/orders/:id/cancel` | Cancelar con motivo |
| POST | `/api/purchasing/orders/:id/receipts` | Registrar recepción (RPC) |
| GET | `/api/purchasing/orders/:id/print` | HTML imprimible (o datos para PDF) |

### 6.4 Recepciones y métricas

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/purchasing/receipts` | Listado |
| GET | `/api/purchasing/receipts/:id` | Detalle |
| GET | `/api/purchasing/stats` | KPIs del dashboard |

### 6.5 Fase 4: facturas y pagos

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET/POST | `/api/purchasing/invoices` | Listar / registrar factura |
| GET/PUT | `/api/purchasing/invoices/:id` | Detalle / editar |
| POST | `/api/purchasing/invoices/:id/payments` | Registrar pago (RPC) |
| GET | `/api/purchasing/payables` | Cuentas por pagar y vencimientos |

### Contrato de respuesta

Mantener el estilo actual: `{ suppliers: [...] }`, `{ order: {...} }`, errores `{ error, details }`.

### KPIs de `GET /api/purchasing/stats`

```json
{
  "stats": {
    "monthSpendCents": 0,
    "openOrders": 0,
    "lateOrders": 0,
    "lowStockCount": 0,
    "pendingPayablesCents": 0,
    "overdueInvoices": 0
  }
}
```

---

## 7. Backend: archivos a crear/modificar

```
backend/database/
  migration_purchasing.sql              # tablas, índices, constraints
  migration_purchasing_functions.sql    # RPCs y contadores
backend/src/
  controllers/
    suppliers.controller.js
    supplies.controller.js
    purchaseOrders.controller.js
    goodsReceipts.controller.js
    purchasing.controller.js            # stats, alerts, payables
  routes/
    purchasing.routes.js                # monta sub-routers
  services/
    purchasingRepository.js             # acceso a Supabase (evita inflar database.js, hoy 831 líneas)
  utils/
    purchasingValidators.js             # esquemas Zod del dominio
    purchasingCalc.js                   # totales, pendientes, transiciones (funciones puras)
  app.js                                # app.use('/api/purchasing', ...)
backend/tests/
  unit/purchasingCalc.test.js
  unit/purchasingValidators.test.js
  integration/purchasing.test.js
```

**Convenciones:**

- `purchasingRepository.js` usa `supabaseAdmin` y recibe siempre `businessId`.
- `purchasingCalc.js` concentra la lógica testeable sin DB:
  - `calcLineTotals({ quantity, unitCostCents, taxRate })`
  - `calcOrderTotals(items)`
  - `pendingQuantity(item)`
  - `canTransition(from, action)`
  - `resolveOrderStatus(items)`
- Las RPC se invocan con `supabaseAdmin.rpc('receive_purchase_order', {...})`.
- Los controladores resuelven el negocio así:

```js
const business = await db.getBusinessByOwnerId(req.user.id)
if (!business) return res.status(400).json({ error: 'You must create a business first' })
```

> Si en el futuro hay staff, se reemplaza por un helper `resolveBusinessAccess(req)` sin tocar los controladores.

---

## 8. Frontend

### 8.1 Rutas

Agregar en `frontend/src/App.jsx` (todas lazy, dentro de `DashboardLayout`):

```
/dashboard/purchasing                 → PurchasingHome
/dashboard/purchasing/orders          → PurchaseOrdersPage
/dashboard/purchasing/orders/new      → PurchaseOrderEditorPage
/dashboard/purchasing/orders/:id      → PurchaseOrderDetailPage
/dashboard/purchasing/suppliers       → SuppliersPage
/dashboard/purchasing/supplies        → SuppliesPage
/dashboard/purchasing/invoices        → SupplierInvoicesPage   (fase 4)
```

### 8.2 Navegación

En `DashboardLayout.jsx`, nueva sección **“Compras”** (icono `Package` o `ShoppingCart`):

| Ítem | Ruta |
|------|------|
| Resumen | `/dashboard/purchasing` |
| Órdenes | `/dashboard/purchasing/orders` |
| Proveedores | `/dashboard/purchasing/suppliers` |
| Insumos | `/dashboard/purchasing/supplies` |
| Facturas | `/dashboard/purchasing/invoices` (fase 4) |

La sección usa el mismo `isActiveItem`, targets de 44px y drawer mobile existentes.

### 8.3 Archivos

```
frontend/src/
  pages/Dashboard/Purchasing/
    PurchasingHome.jsx
    PurchaseOrdersPage.jsx
    PurchaseOrderEditorPage.jsx
    PurchaseOrderDetailPage.jsx
    SuppliersPage.jsx
    SuppliesPage.jsx
    SupplierInvoicesPage.jsx
  components/purchasing/
    StatusBadge.jsx
    SupplierForm.jsx
    SupplyForm.jsx
    OrderItemsEditor.jsx
    OrderTotals.jsx
    ReceiveOrderDrawer.jsx
    StockBadge.jsx
    MovementList.jsx
  hooks/
    usePurchasing.js            # queries: suppliers, supplies, orders, stats
    usePurchasingMutations.js   # mutations + invalidación
  lib/queryKeys.js              # nuevo bloque purchasing
  services/api.js               # suppliersApi, suppliesApi, purchaseOrdersApi, ...
  validators/purchasing.js      # espejo de Zod para UX
```

### 8.4 Query keys

```js
purchasing: {
  all: ['purchasing'],
  suppliers: {
    all: ['purchasing', 'suppliers'],
    list: (filters) => ['purchasing', 'suppliers', 'list', filters],
    detail: (id) => ['purchasing', 'suppliers', 'detail', id],
  },
  supplies: {
    all: ['purchasing', 'supplies'],
    list: (filters) => ['purchasing', 'supplies', 'list', filters],
    detail: (id) => ['purchasing', 'supplies', 'detail', id],
    alerts: () => ['purchasing', 'supplies', 'alerts'],
    movements: (id) => ['purchasing', 'supplies', 'movements', id],
  },
  orders: {
    all: ['purchasing', 'orders'],
    list: (filters) => ['purchasing', 'orders', 'list', filters],
    detail: (id) => ['purchasing', 'orders', 'detail', id],
  },
  invoices: { all: ['purchasing', 'invoices'], list: (f) => ['purchasing', 'invoices', 'list', f] },
  stats: () => ['purchasing', 'stats'],
}
```

Invalidación: toda mutación invalida su lista y, si afecta stock o estado, también `stats` y el detalle de la OC.

### 8.5 Pantallas y UX

**PurchasingHome**
- 4 `StatCard`: gasto del mes, órdenes abiertas, insumos bajo mínimo, facturas por vencer.
- Bloque de alertas: stock crítico + OC atrasadas + pagos vencidos.
- Últimas 5 OC con estado.
- CTAs: “Nueva orden”, “Registrar recepción” (si hay OC pendientes).

**SuppliersPage**
- Búsqueda por nombre/email/tax_id; filtro activos/inactivos.
- Tabla en desktop, cards apiladas en mobile.
- Drawer crear/editar con validación inline (email, teléfono, términos de pago).
- Acción desactivar con `ConfirmDialog` que explica que el historial se conserva.

**SuppliesPage**
- Filtro por categoría, búsqueda y toggle “solo stock bajo”.
- `StockBadge`: `Sin stock` (rojo), `Bajo` (ámbar), `OK` (verde).
- Columnas: insumo, SKU, categoría, stock, mínimo, último costo, acciones.
- Drawer crear/editar + drawer “Ajustar stock” (cantidad con signo, motivo obligatorio).
- Historial de movimientos por insumo.

**PurchaseOrdersPage**
- Filtros: estado (chips/tabs), proveedor, rango de fechas, búsqueda por número.
- Badge de estado con los 6 estados.
- Botón “Nueva orden”.

**PurchaseOrderEditorPage**
- Cabecera: proveedor (select con búsqueda), fecha esperada, moneda, notas.
- `OrderItemsEditor`: filas con insumo, cantidad, unidad, costo unitario, IVA %, subtotal; agregar/quitar; estado vacío.
- Totales en vivo con `formatCurrency`; se muestran como referencia, el backend recalcula.
- Acciones: “Guardar borrador”, “Aprobar y enviar” (si el umbral lo permite).
- Validación: proveedor obligatorio, ≥ 1 ítem, cantidades > 0, costos ≥ 0.
- En mobile, cada ítem se edita en card; sin tablas horizontales.

**PurchaseOrderDetailPage**
- Cabecera con número, proveedor, estado, fechas, total.
- Timeline de eventos (`purchase_order_events`).
- Ítems con progreso recibido/pedido (barra o texto `2 / 5`).
- Recepciones registradas.
- Acciones según estado: aprobar, enviar, recibir, cancelar, imprimir.
- `ReceiveOrderDrawer`: por línea, cantidad pendiente, input “recibir ahora”, costo real, nota; valida ≤ pendiente; confirma y refresca stock.
- “Imprimir” usa una vista print-friendly del navegador (sin dependencia de PDF en v1).

**SupplierInvoicesPage (fase 4)**
- Lista con aging: pendiente, parcial, pagada, vencida.
- Registrar factura vinculada a OC (opcional), adjuntar PDF (Supabase Storage).
- Registrar pago parcial/total.
- Totales por vencer y vencidos.

### 8.6 Accesibilidad y responsive

- Reutilizar `ResponsiveModal` (drawer en mobile, dialog en desktop).
- Targets ≥ 44px, `aria-current` en nav, `focus-visible`.
- Estados de carga con `Skeleton`, vacíos con `EmptyState`.
- Errores de API con `toast` y mensaje accionable.
- Nada de tablas con scroll horizontal en mobile.

---

## 9. Fases, entregables y estimación

Estimación para **1 desarrollador full-stack** con el codebase actual. Incluye tests y revisión, no incluye diseño gráfico nuevo.

| Fase | Alcance | Días | Entregable |
|------|---------|------|------------|
| **0. Cierre funcional** | Confirmar reglas de IVA, umbral de aprobación, unidades, roles, alcance de facturas | 1–2 | Este plan ajustado + criterios cerrados |
| **1. Base + proveedores + insumos** | Migración, RPC de stock, CRUD proveedores/categorías/insumos, alertas, pantallas y hooks | 5–7 | Catálogo y stock funcionando con tests |
| **2. Órdenes de compra** | CRUD, totales, estados, aprobación, envío, numeración, auditoría, impresión | 5–7 | OC completa de borrador a enviada |
| **3. Recepciones + stock** | RPC de recepción, recepciones parciales/totales, movimientos, integración de stock, drawer | 4–6 | Stock actualizado por recepción, sin sobre-recepción |
| **4. Facturas + pagos** | Facturas, 3-way match básico, pagos parciales, vencimientos, storage de adjuntos | 5–7 | Cuentas por pagar y alertas |
| **5. Reportes y pulido** | Gasto por proveedor/categoría, varianza de precios, export CSV, optimización mobile, seeds demo | 3–5 | Dashboard de compras y exportables |
| **Buffer** | Imprevistos, migración de datos, ajustes de UX | 5 | — |
| **Total** | | **≈ 28–39 días hábiles** | |

### Orden de merge recomendado

1. Migraciones + RPC (sin UI) → tests de DB/RPC.
2. Backend de proveedores/insumos → tests de integración.
3. Frontend catálogo → prueba manual.
4. Backend OC → frontend OC → recepciones.
5. Facturas/pagos.
6. Reportes.

Cada fase debe dejar `npm test` (backend y frontend) y `npm run build` en verde, porque CI ya bloquea el merge.

---

## 10. Criterios de aceptación

### Fase 1

- [ ] Crear/editar/desactivar proveedor; no se puede borrar uno con OC.
- [ ] Crear insumo con unidad, stock mínimo y stock inicial 0.
- [ ] Ajuste manual de stock genera movimiento y actualiza `current_stock`.
- [ ] Insumo con `current_stock <= min_stock` aparece en alertas.
- [ ] Un usuario del negocio A no ve datos del negocio B (probado por API).

### Fase 2

- [ ] Crear OC con 2 ítems calcula subtotal, IVA y total correctos en servidor.
- [ ] Editar ítems solo en `draft`.
- [ ] Aprobar y enviar cambia estado y registra eventos/fechas.
- [ ] Cancelar una OC sin recepciones funciona; con recepciones se rechaza con 409.
- [ ] El número `OC-YYYY-0001` es único y correlativo por negocio.
- [ ] La OC impresa muestra datos del negocio, proveedor, ítems y totales.

### Fase 3

- [ ] Recepción parcial deja `partially_received` y pendientes correctos.
- [ ] Recepción del saldo pasa a `received`.
- [ ] No se puede recibir más que el pendiente (400 y sin cambios).
- [ ] Stock aumenta exactamente lo recibido; se crea 1 movimiento por línea.
- [ ] Si la RPC falla, no queda recepción ni movimiento parcial.

### Fase 4

- [ ] Registrar factura con número único por proveedor.
- [ ] Pago parcial deja `partial`; pago total deja `paid`.
- [ ] Factura vencida aparece como `overdue` y en cuentas por pagar.
- [ ] No se puede pagar más que el saldo.

### Transversal

- [ ] Mobile: nav, tablas/cards, drawers y formularios usables a 375px.
- [ ] `npm test` y `npm run build` verdes.
- [ ] Sin `console.log` ni credenciales nuevas obligatorias.

---

## 11. Testing

### Backend (Jest, patrón actual con Supabase mockeado)

- **Unitarios** (`purchasingCalc`): totales con redondeo, IVA, pendientes, transiciones válidas/inválidas, estado resultante tras recepciones.
- **Unitarios** (`purchasingValidators`): cantidades, costos, moneda, unidad, IDs.
- **Integración** (`supertest`): 
  - 401 sin token, 403 con rol `client`.
  - aislamiento entre negocios.
  - OC inválida (sin ítems, cantidad 0, costo negativo).
  - transiciones no permitidas → 409.
  - recepción sobre pendiente → 400.
- **RPC**: si se puede usar un Supabase local en CI, test de integración real; si no, tests de contrato con el mock y prueba manual documentada.

### Frontend (Vitest + Testing Library)

- `OrderItemsEditor`: agregar/quitar líneas, totales en vivo.
- `ReceiveOrderDrawer`: valida pendiente, deshabilita submit inválido.
- `StatusBadge`: mapea los 6 estados.
- `SuppliersPage` / `SuppliesPage`: estado vacío, error y carga.

### Manual (checklist por release)

- Flujo completo: proveedor → insumo → OC → aprobar → enviar → recibir parcial → recibir total → factura → pago.
- Prueba en 375px, 768px y 1440px.
- Impresión de OC.

---

## 12. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| Stock inconsistente por operaciones no atómicas | Alto | Toda mutación de stock vía RPC con `FOR UPDATE` |
| Recepciones concurrentes de la misma OC | Alto | Bloqueo de fila de la OC en la RPC |
| Totales manipulados desde el cliente | Alto | Recalcular siempre en servidor; ignorar totales enviados |
| Cambios de catálogo alteran historial | Medio | Snapshot de descripción/unidad/costo en ítems |
| Duplicados de proveedores/insumos | Medio | Búsqueda + índice por `tax_id`/`sku`; aviso en UI |
| Unidades incompatibles (caja vs unidad) | Medio | v1 unidad única por insumo; evaluar `pack_size` en fase 5 |
| Multi-moneda | Medio | Moneda por OC; sin conversión; reportes separados por moneda |
| Crecimiento de `database.js` | Bajo | `purchasingRepository.js` separado |
| Adjuntos de facturas | Bajo | Supabase Storage con bucket privado y URLs firmadas |
| Roles insuficientes (compras vs admin) | Bajo | v1 dueño solamente; helper de acceso preparado para staff |
| Migración de datos existentes | Bajo | El módulo arranca vacío; no toca tablas actuales |

---

## 13. Fuera de alcance (v1)

- Contabilidad formal, asientos contables y conciliación bancaria.
- Facturación electrónica / integración con AFIP, SAT, DIAN, etc.
- Conversión automática de unidades y recetas/BOM.
- Multi-depósito o multi-sucursal.
- Lector de códigos de barras y app móvil nativa.
- Portal del proveedor para confirmar OC.
- Aprobaciones multinivel y firmas.
- Predicción de demanda / reposición automática.
- Integración con Mercado Pago/Stripe para pagar a proveedores.

---

## 14. Decisiones abiertas (necesito confirmar antes de implementar)

1. **Impuestos**: ¿el costo unitario ya incluye IVA o se carga por línea como en el plan? ¿Qué alícuotas usar por defecto (21 %, 10,5 %, exento)?
2. **Aprobación**: ¿toda OC requiere aprobación o solo por encima de un monto? ¿Quién aprueba?
3. **Unidades**: ¿alcanza una unidad por insumo o necesitan comprar “caja” y consumir “unidad” desde el inicio?
4. **Facturas**: ¿la factura del proveedor debe coincidir 1:1 con una OC o puede agrupar varias OC?
5. **Pagos**: ¿registran pagos parciales o solo “pagada/pendiente”?
6. **Alcance del stock**: ¿solo insumos de compra o también productos de venta?
7. **Adjuntos**: ¿necesitan subir PDF/foto de factura y remito?
8. **Notificaciones**: ¿email al proveedor al enviar la OC? ¿Recordatorios de vencimiento al dueño?
9. **Datos iniciales**: ¿prefieren carga manual o importación CSV de proveedores/insumos?
10. **Roles**: ¿solo el dueño gestiona compras o habrá un rol “compras/staff”?

---

## 15. Próximo paso sugerido

1. Revisar y responder las decisiones abiertas de la sección 14.
2. Ajustar este documento (versión 1.1).
3. Arrancar fase 1 con la migración y las RPC, que son la base de todo lo demás.
