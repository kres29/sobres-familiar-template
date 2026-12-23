# SPEC-01 · Arquitectura base `sobres-personal-template`

| Campo | Detalle |
| --- | --- |
| Proyecto | `sobres-personal-template` |
| Tipo de cambio | Nuevo proyecto (MVP PWA zero-backend) + pulido `unslop-anything treat` |
| Estado | Implementado, verificado y desplegado en producción |
| Fecha | 2026-12-23 |
| Rama | `main` (`https://github.com/kres29/sobres-familiar-template`) |
| Producción | `https://sobres-familiar-template.krespo29.workers.dev` (Cloudflare Workers Static Assets) |
| SPEC origen | `SPEC-00_sobres-personal-template` (archivada en `Implementadas`) |

## 1. Objetivo

Crear una plantilla PWA **zero-backend** reutilizable para que amigos y familiares gestionen su presupuesto mensual por sobres y huchas de ahorro desde el móvil, usando su propio Google Sheets en Google Drive como base de datos única.

## 2. Alcance técnico y archivos afectados

- **Configuración y PWA:** `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.env.example`, `.gitignore`, `public/*` (iconos PWA y `apple-touch-icon.png` 180×180).
- **Cliente Google (sin backend ni client secret):**
  - `src/api/googleAuth.ts`: GIS OAuth 2.0 Token Model, scope `drive.file`, `access_token` solo en memoria y renovación / `AuthExpiredError`.
  - `src/api/sheetProvisioner.ts`: búsqueda/creación de *"Gestor Sobres Personal"* en Drive v3 + seed de las 4 pestañas (`Movimientos A:O`, `Categorias A:F`, `Configuracion A:C`, `Notas A:H`). Solo guarda `spreadsheetId` en `localStorage`.
  - `src/api/sheetsClient.ts`: `values:batchGet`, `append`, `update`, borrado físico `deleteDimension` y renombrado en lote de categorías.
- **Dominio puro TypeScript y tests:**
  - `src/domain/normalize.ts`, `src/domain/envelopes.ts` (cálculo en céntimos enteros), `src/domain/presets.ts` (*Personal básico*, *Con huchas*, *En pareja*).
  - `src/domain/envelopes.test.ts` (7 tests Vitest).
- **Estado y UI reutilizada con feature flags:**
  - `src/store/appStore.ts`: soporte unificado para Modo Demo (`?demo=1`) y Modo Google Sheets.
  - `src/types/finance.ts`, `src/App.tsx`, `src/main.tsx`, `src/vite-env.d.ts`, `src/styles.css`, `src/utils/format.ts`, `src/utils/shortcuts.ts`.
  - `src/components/OnboardingView.tsx`, `MovementForm.tsx`, `MovementEditModal.tsx`, `MovementRow.tsx`, `MovementsHistory.tsx`, `RecentMovementsList.tsx`, `EnvelopeFeedbackCard.tsx`, `EnvelopesPanel.tsx`, `CategoriesManager.tsx`, `NotesPanel.tsx`.
- **Pulido `unslop-anything treat`:**
  - Tokens CSS unificados en `.onboarding-card`, `.preset-card`, `.reconnect-banner`, `.flags-strip`.
  - Copy sin jerga técnica (`drive.file`) en login y confirmación inline en `Cambiar de hoja`.
  - `.unslop-anything/chart.md` y `.unslop-anything/visits/2026-12-23-2029-onboarding-login.md`.
- **Despliegue y privacidad pública:** `wrangler.jsonc` (Cloudflare Workers Static Assets con fallback SPA), `public/privacy.html` (`/privacy.html`), `navigateFallbackDenylist` en `vite.config.ts` y `.github/workflows/sync-readme.yml`.
- **Documentación:** `README.md` (con `## Ficha de estado` en tabla estándar, arquitectura y guía de Google Cloud/Cloudflare) y `docs/specs/SPEC-01-sobres-personal-template.md`.

## 3. Plan de pruebas y verificación

- **Login Google real en local y producción:** probado y aprobado por Pablo en `http://localhost:5174` y `https://sobres-familiar-template.krespo29.workers.dev` (sin Cloudflare Access).
- **Modo Demo (`/?demo=1`):** 3 plantillas operativas en memoria.
- **Vitest (`npm test`):** `1 passed, 7 passed (7)` en `204ms`.
- **Build estático (`npm run build`):** `tsc && vite build` OK en `293ms` (`dist/` PWA con 10 entradas precacheadas).
- **Seguridad y privacidad:** `.env` ignorado por Git (solo `VITE_GOOGLE_CLIENT_ID`, sin *client secret*). Sin referencias a `/api/v1`, `service-account` ni nombres personales.
- **Wiring (`unslop-anything`):** `124/124 handlers, 31/31 ids, 23/23 files` preservados tras el pulido.
