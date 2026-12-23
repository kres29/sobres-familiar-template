# Sobres Personal Template

## Ficha de estado

- **Objetivo:** Plantilla PWA zero-backend para que amigos y familiares gestionen su presupuesto mensual por sobres y huchas de ahorro desde el móvil usando su propio Google Sheets en Google Drive como base de datos única.
- **Estado actual:** `SPEC-01` implementada, aprobada y pulida (`unslop-anything treat`) el 2026-12-23: auth GIS (`drive.file`), auto-aprovisionamiento con 3 plantillas de onboarding, cliente Sheets v4 (`batchGet` / `append` / `update` / `deleteDimension`), dominio TS con tests Vitest (7/7), feature flags en `Configuracion`, Modo Demo en memoria y login real con Google verificado en local. Pendiente de subir a GitHub y desplegar en hosting estático (Cloudflare Pages / Vercel / GitHub Pages).
- **Despliegue y puerto:** Estático (Cloudflare Pages / Vercel / GitHub Pages). Desarrollo local con Vite (`npm run dev`, puerto `5173`/`5174`). Sin backend ni puerto de API.
- **Stack y datos:** React 18, TypeScript, Vite, `vite-plugin-pwa`, Vitest. Datos en el Google Sheets del usuario (`Movimientos A:O`, `Categorias A:F`, `Configuracion A:C`, `Notas A:H`).
- **Pendiente / Próximos pasos:** Subir repo a GitHub, conectar Cloudflare Pages / Vercel / GitHub Pages con `VITE_GOOGLE_CLIENT_ID`, añadir el dominio final y los Gmail de amigos/familiares en Google Cloud Console y (opcional) personalizar iconos PNG propios.

## Cómo funciona

- **Zero-backend:** el navegador habla directamente con Google Drive API v3 y Google Sheets API v4 mediante Google Identity Services (OAuth 2.0 Token Model).
- **Privacidad:** el `access_token` solo vive en memoria (nunca en `localStorage` ni cookies). En `localStorage` solo se guarda el `spreadsheetId` de la hoja del usuario.
- **Scope mínimo:** `https://www.googleapis.com/auth/drive.file` (la app únicamente accede a la hoja que ella misma crea).
- **Feature flags en la pestaña `Configuracion`:**
  - `modo_pareja` (`TRUE` | `FALSE`): muestra/oculta el selector de persona y filtros por persona.
  - `usar_efectivo_fisico` (`TRUE` | `FALSE`): muestra/oculta la conciliación de efectivo pendiente y etiquetas de sobre físico.
  - `usar_notas` (`TRUE` | `FALSE`): muestra/oculta la pestaña Notas.
  - `persona_1`, `persona_2`: nombres mostrados cuando `modo_pareja=TRUE`.
  - `moneda`: por defecto `EUR`.
  - `medio_pago`: filas múltiples (ej. `Tarjeta`, `Efectivo`, `Bizum`, `Transferencia`).

## Desarrollo local y Modo Demo

```bash
npm install
cp .env.example .env   # Opcional para modo demo
npm run dev
```

- **Modo Demo (sin OAuth):** pulsa *"Probar modo demo (sin cuenta)"* o abre `/?demo=1` (opcional `&preset=personal|huchas|pareja`).
- **Tests de dominio:** `npm test`
- **Build estático:** `npm run build` (para GitHub Pages en subruta, define `VITE_BASE_PATH=/<repo>/`).

## Configurar Google Cloud (`VITE_GOOGLE_CLIENT_ID`)

1. Entra en Google Cloud Console y **crea un proyecto nuevo** (recomendado separarlo de la app familiar para mantener orígenes, pantalla de consentimiento y métricas aisladas).
2. En **APIs y servicios → Biblioteca**, habilita:
   - **Google Drive API**
   - **Google Sheets API**
3. En **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo: *Externo*.
   - Nombre de la app: ej. `Gestor Sobres Personal`.
   - Scopes: añade `https://www.googleapis.com/auth/drive.file`.
   - En fase de pruebas añade los correos de los amigos/familiares en *Usuarios de prueba* (hasta que publiques la app).
4. En **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth**:
   - Tipo: **Aplicación web**.
   - **Orígenes autorizados de JavaScript:**
     - `http://localhost:5173` (o el puerto de Vite que uses)
     - Tu dominio final estático (ej. `https://tu-usuario.github.io` o `https://sobres.tu-dominio.pages.dev`)
   - **URIs de redirección autorizados:** no hace falta ninguno para el modelo de token de GIS.
5. Copia el ID de cliente (`*.apps.googleusercontent.com`) en `.env` como `VITE_GOOGLE_CLIENT_ID`. No se usa ni se expone ningún *client secret*.
