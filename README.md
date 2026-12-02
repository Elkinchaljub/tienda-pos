# Mi Tienda

Offline-first point of sale for a Colombian neighborhood store (tienda de barrio). The owner can sell, track inventory, collect fiado, and close the cash drawer on a cheap Android phone, including when the signal drops.

This version is an installable PWA (React, TypeScript, Vite). There is no backend and no account to configure. Everything lives in IndexedDB on the phone. The data layer already records every change so a later Supabase sync can be added without rewriting the screens.

## Run it

```bash
npm install
npm test
npm run dev
```

Open the URL Vite prints (it is a phone-shaped layout, so a narrow window is enough).

Production build and local preview:

```bash
npm run build
npm run preview
```

On Chrome for Android, open the preview (or any HTTPS host of the `dist/` folder) and choose **Instalar app** or **Añadir a pantalla principal**. The first visit needs a connection. After that the service worker keeps the app on the phone and sales, fiado, and caja work with no signal. Refresh once after install so the worker takes control.

There is no hosted preview URL in this repository. `dist/` is a static site and can be uploaded to any HTTPS host.

## First screen

The first launch asks for the store, a cell number, the tax regime, a 4-digit PIN, and Habeas Data consent. That PIN is how the owner and the cashier open the app. The cell number is stored so a later OTP login can be attached to the same person.

The register opens on favorites. A normal sale is three taps: the product, **Cobrar**, and the payment method. **Calcular cambio** is there when the customer pays with a larger bill.

## Money rules

Pesos are integers. Thousands use a dot (`$12.500`). Each line is rounded to the nearest peso, including half a pound.

Neighborhood prices snap to **$50** below $1.000 and to **$100** from $1.000 up. When a purchase costs more than the previous one, the app says how much the margin fell and offers a new sale price that restores the old margin, then snaps it to that grid. The suggestion is never below the new cost.

The drawer expected cash is the signed sum of the shift: base, cash sales, cash abonos, business expenses, personal expenses, owner withdrawals, cash purchases, and voids. Personal money is listed apart from business expenses, and both leave the drawer. Nequi, Daviplata, and transfers are reported but are not in the drawer. Closing stores the counted amount and the difference. Nothing in sales, abonos, or caja is deleted; a mistake is voided with a reason and the person who did it.

## What is in this version

| ID | Status |
| --- | --- |
| RF-01 | Sale in three taps: product, **Cobrar**, payment. Quantity defaults to 1. |
| RF-02 | Search by name (accents ignored), barcode typed or read with the camera, and favorites. |
| RF-03 | Bulk and fractions (1/4, 1/2, 1 libra, media panela, and so on). |
| RF-04 | Efectivo, Nequi, Daviplata, transferencia, fiado, and mixed. |
| RF-05 | Change is calculated from the cash received. |
| RF-06 | Void a sale with a reason and the user. Stock and fiado are reversed. |
| RF-10 | Seed catalog of common Colombian products (barcode, name, category, emoji). Prices are examples. |
| RF-11 | New product with name, price, and an optional photo. |
| RF-12 | Cost, sale price, and margin. |
| RF-13 | Stock drops on each sale. |
| RF-14 | Minimum-stock alert. |
| RF-15 | Inventory adjustment with a reason: count, loss, own consumption, or other. |
| RF-19 | Purchase from a supplier. Stock goes up and the latest cost is saved. |
| RF-24 | Customer card: name, cell, address, credit limit, and consent. |
| RF-25 | A sale can go on fiado. Partial abonos are recorded. |
| RF-26 | Balance per customer and total owed (**Te deben**). |
| RF-27 | A charge past the limit is blocked. The owner can override; the cashier cannot. |
| RF-30 | Open the drawer with a starting base. |
| RF-31 | Business expenses, personal expenses, and owner withdrawals. |
| RF-32 | Close: expected vs counted, and the difference. |
| RF-33 | Personal spending and withdrawals are separated from business expenses. |
| RF-37 | Sales for the day, week, and month, plus ticket average and sale count. Weeks start Monday, America/Bogota. |
| RF-38 | Gross profit from the cost captured on each line at sale time. |
| RF-39 | Most and least sold products. |
| RF-40 | Inventory value at cost. |
| RF-43 | Partial. The cell number is stored and the auth shape can grow an OTP provider. Real SMS/WhatsApp OTP is not in this version. |
| RF-44 | Owner and cashier, each with a PIN. The cashier sells, takes abonos, and opens or closes the drawer. The cashier does not see cost, margin, profit, purchases, or the audit log, and cannot delete or deactivate records. |
| RF-45 | Audit log for voids, stock adjustments, price changes, purchases, caja, and user changes. |
| RL-01 | Store tax regime: no responsable de IVA, responsable, or régimen simple. |
| RL-05 | Express consent for the owner at setup and for each fiado customer, with the policy version and timestamp. |
| RL-06 | Privacy policy and terms inside the app. Both are marked **BORRADOR** and need a lawyer before real use. SIC database registration is called out as a legal step, not something the app can do. |
| RU-02 | Cost-increase alert with the old and new margin. |
| RU-03 | Suggested sale price on the $50 / $100 grid. |
| RD-01 | Each payment stores method, amount, and time. |
| RD-02 | Cost and sale price on the product, and cost on every sale line. |
| RD-03 | Purchases store supplier, lines, cost, and time. |
| RD-04 | Fiado balance plus each charge and abono. |
| RD-05 | Owner withdrawals and personal vs business expenses. |
| RD-06 | Usage events: setup, session, and an hourly heartbeat. |
| RD-07 | Store latitude and longitude when the phone allows it. |
| RNF-01 | Selling, fiado, and caja work offline after the first load. Sync is queued, not sent, until a backend exists. |
| RNF-02 | PWA. The precache is about 1 MB, far under 30 MB. |
| RNF-03 | Product search runs in memory. A 2,000-product search is covered by a test with a 200 ms budget. |
| RNF-04 | Large targets, icons or emoji, and short Colombian Spanish. |
| RNF-06 | PIN gate and a hidden cost/profit view for the cashier. IndexedDB is not encrypted. There is no fingerprint. |
| RNF-09 | Every row has `storeId` and a client UUID, ready for multi-tenant Postgres. The UI is one store per phone. |
| RNF-10 | Sales, abonos, and caja movements are voided, never deleted. |
| RNF-11 | Colombian Spanish, integer pesos, dot as the thousands separator. |

Out of scope until a later phase: RF-07–RF-09, RF-16–RF-18, RF-20–RF-23, RF-28–RF-29, RF-34–RF-36, RF-41–RF-42, RF-46–RF-47, RL-02–RL-04, RL-07, RU-01, RU-04–RU-20, live sync (RNF-01 remainder, RNF-05, RNF-07, RNF-08), and the credit module.

## Tests

```bash
npm test
```

The money tests cover line totals (including fractions), change, margins, barrio rounding, the “oil went up 8%, margin 18% to 11%, suggest $10.800” case, fiado limits and abonos, and drawer expected-vs-counted with personal expenses separated.

A service test runs the whole till on a fake IndexedDB: open caja, sell with each payment method including fiado and a mixed tender, register an abono, block a sale past the limit, void a cash sale without deleting it, book a purchase whose cost increase produces the suggested price, separate personal and business cash, close with a shortage, and build the day report. A second test checks that a cashier can sell and close, and cannot open reports, deactivate a product, withdraw cash, or override the fiado limit.

## Sync, when you add Supabase

`src/sync/sync.ts` is the seam.

- Every business row has `id` (a UUID created on the phone), `storeId`, `createdAt`, `updatedAt`, `version`, and `syncStatus`.
- Each write also upserts one outbox row, `entity:id`, with the latest payload. Editing a product twice does not queue two copies. New sales are new ids.
- `SyncEngine.flush` pushes the outbox. `LocalTransport` accepts nothing, so the queue stays on the phone. **Intentar sincronizar** in Ajustes says so.
- `SupabaseTransport` is selected only when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set (see `.env.example`). Its push and pull still throw, on purpose, until the tables exist.
- `applyPulled` keeps a pending local edit. Otherwise a newer remote version wins. Financial rows are updates (`status: voided`), not deletes.

To turn that on later:

1. Create a Supabase project and one Postgres table per entity in `SYNC_TABLES` (`stores`, `users`, `products`, `customers`, `sales`, `saleLines`, `payments`, `abonos`, `suppliers`, `purchases`, `purchaseLines`, `shifts`, `movements`, `stockMoves`, `audit`, `usage`). Use the client UUID as the primary key and `store_id` on every row.
2. Enable RLS so a user only reads and writes their `store_id`. Do not grant `DELETE` on sales, payments, abonos, shifts, or movements.
3. Implement `SupabaseTransport.push` as an upsert on `id`, then `pull` with `updated_at` greater than the cursor stored in the local `meta` table.
4. On `online`, call `flush` then `pull`. The engine already ignores an outbox row that changed while the push was in flight, so a retried upsert cannot duplicate a sale.
5. Move product photos to Storage. Today they are small JPEGs in IndexedDB.
6. Review PIN hashes before syncing `users`. They are SHA-256 with a per-user salt, which is fine on one phone and needs a decision before it leaves the device.

## OTP later

`authProvider` on the user is `'pin'` today. `src/domain/pin.ts` already normalizes a Colombian mobile (`3XXXXXXXXX`).

1. Add an `AuthGateway` with `requestVerification(phone)` and `confirmCode(phone, code)` (Supabase phone auth or a WhatsApp/SMS provider).
2. Run that step in setup before the PIN is saved, and attach the Supabase user id to the owner row.
3. Keep the PIN for opening the shared phone during the day. OTP proves who owns the store; the PIN keeps the cashier out of profit and cost.

## Legal

The privacy policy and the terms are drafts for Ley 1581 de 2012. They are labeled as such in the app. A lawyer should review them, name the data controller, and decide whether the database must be registered with the SIC before any pilot. Electronic invoicing (RL-02–RL-04) is not started. The regime setting is what a later Alegra or Siigo connection would read.

## Layout

- `src/domain` — money, dates, search, and reports. No browser APIs except `Intl`.
- `src/db` — Dexie schema and the seed catalog.
- `src/services` — the only place that writes. Role checks live here, not only in the buttons.
- `src/sync` — outbox, pull conflict rule, and the two transports.
- `src/ui` — Spanish screens. Hash routes, so a reload stays on one URL for the service worker.
