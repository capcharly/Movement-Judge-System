# Movement Judgment System (MJS) — fase 1

Plataforma para eventos de baile: cuentas de usuario, perfiles, eventos, inscripciones y **pagos con comprobante verificado por IA**.

**Stack:** Next.js 16 (App Router) · React 19 · Supabase (Postgres + RLS, Auth, Storage privado) · Claude (visión) · Vercel.

## Puesta en marcha

1. **Supabase:** crea un proyecto. En *SQL Editor* ejecuta `supabase/migrations/0001_init.sql`.
2. **Claves:** *Project Settings → API*: URL, `anon` y `service_role`.
3. **Auth:** *Authentication → URL Configuration*: Site URL = tu dominio; Redirect URL = `https://TU-DOMINIO/auth/confirm`.
   Plantilla de correo *Confirm signup*: el enlace debe ser `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`.
4. **Anthropic:** crea una API key en console.anthropic.com.
5. **Vercel:** importa este repo y define las variables de `.env.example`. `SUPABASE_SERVICE_ROLE_KEY` y `ANTHROPIC_API_KEY` solo en servidor (sin `NEXT_PUBLIC_`).
6. Regístrate en `/registro`, confirma el correo y crea tu evento en `/organizador`.

Local: `cp .env.example .env.local`, llena valores, `npm install && npm run dev`.

## Verificación de comprobantes

El competidor sube la imagen en `/perfil`. El servidor (service role) la lee con Claude y aplica reglas deterministas (`src/lib/rules.ts`):
legible · monto = declarado y ≤ saldo · misma moneda · fecha no futura y ≤ 180 días · beneficiario coincide · sin señales de edición · referencia no duplicada.
Todo OK → `verificado (auto)`. Si no → `revisión` con los motivos para que el organizador apruebe o rechace.

> La verificación lee la imagen; **no consulta al banco**. Para conciliación real hará falta la fase de pagos en línea.

## Seguridad

- RLS en todas las tablas. El competidor solo puede crear pagos `source='perfil'`, `status='revision'`, sin `verified_by` ni `ai`.
- Bucket `receipts` privado; ruta `<evento>/<usuario>/<pago>.<ext>`; se abre con URL firmada de 60 s.
- `npm test` ejecuta pruebas de reglas/saldos y de RLS (Postgres en memoria).

## Pendiente
- Fase 2: jueceo (paneles 2–8 jueces, acceso por QR+PIN), minuto a minuto en tiempo real, resultados, fotos, música con revisión de DJ, inglés.
- Fase 3: pagos en línea (Stripe / Mercado Pago con webhook).
