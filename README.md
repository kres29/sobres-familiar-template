# Gestor Sobres Personal (Template Zero-Backend)

Plantilla web progresiva (**PWA**) *mobile-first* y **100% zero-backend** para que amigos y familiares gestionen su presupuesto mensual por sobres (físicos o virtuales), huchas de ahorro acumuladas y notas o listas, utilizando **su propio Google Sheets en Google Drive** como base de datos única.

> Especificación técnica y funcional completa en [`docs/specs/SPEC-01-sobres-personal-template.md`](docs/specs/SPEC-01-sobres-personal-template.md).

---

## Ficha de estado

| Campo | Detalle |
| :--- | :--- |
| **Objetivo** | Plantilla PWA zero-backend reutilizable para terceros (amigos/familiares) de presupuesto mensual por sobres, huchas de ahorro y notas/listas, usando el Google Sheets de cada usuario en su propio Drive. |
| **Estado actual** | En producción en Cloudflare Workers (`https://sobres-familiar-template.krespo29.workers.dev`) · `SPEC-00`/`SPEC-01` implementada, aprobada, pulida (`unslop-anything treat`), desplegada y verificada con login Google real y política de privacidad en `/privacy.html` · Actualizado `2026-12-23` |
| **Despliegue y puerto** | Producción estática en Cloudflare Workers (`https://sobres-familiar-template.krespo29.workers.dev`, `wrangler.jsonc`, SPA fallback) + local con Vite (`http://localhost:5173` / `5174`). Sin backend ni puerto de API. |
| **Stack y datos** | React 18, TypeScript, Vite, `vite-plugin-pwa`, Vitest · Google Identity Services (Token Model, scope mínimo `drive.file`, token solo en memoria) + Drive API v3 y Sheets API v4 directas desde el navegador. |
| **Pendiente / Próximos pasos** | Sin bloqueos críticos; recoger feedback de amigos/familiares, valorar iconos PNG propios diferenciados de `gestor-sobres-familiar` y añadir el secret `RCLONE_CONF` en GitHub si se desea sincronización automática de este `README.md`. |

---

## Funcionalidades principales

1. **Acceso sin servidor y Onboarding en 1 paso**
   - Login con Google directamente en el navegador mediante **Google Identity Services (GIS)** y scope mínimo `drive.file`.
   - El `access_token` vive **únicamente en memoria** (nunca en `localStorage` ni cookies). En `localStorage` solo se guarda el `spreadsheetId`.
   - Banner limpio **"Reconectar con Google"** si la sesión caduca (~1 h) sin perder el estado en pantalla.
   - Al primer acceso, busca o crea automáticamente la hoja **`Gestor Sobres Personal`** en el Drive del usuario con 3 plantillas a elegir: **Personal básico**, **Con huchas** y **En pareja**.
   - **Modo Demo sin cuenta (`/?demo=1`)** en memoria (opcional `&preset=personal|huchas|pareja`).

2. **5 pestañas adaptables por Feature Flags**
   - **Registrar**: alta rápida de gastos/ahorro, atajos frecuentes, autocompletado sin tildes, saldo en vivo del sobre/hucha y aviso de sobre físico si procede.
   - **Historial**: búsqueda sin tildes, filtros combinables (mes, tipo, categoría y persona si `modo_pareja=TRUE`), edición y borrado físico de fila (`deleteDimension`).
   - **Sobres y Huchas**: resumen mensual con selector de mes, efectivo pendiente de retirar (si `usar_efectivo_fisico=TRUE`), sobre físico `Tarjeta` acumulado y huchas de ahorro históricas.
   - **Categorías**: creación/edición en *bottom sheet* con renombrado en lote en `Movimientos`, más vista de ajustes activos y opción **Cambiar de hoja** con confirmación inline.
   - **Notas y Listas** (si `usar_notas=TRUE`): notas libres, tareas y lista de la compra con *checkboxes*, añadido rápido y fijado.

---

## Arquitectura y Stack

- **Frontend / PWA**: React 18, TypeScript, Vite, `vite-plugin-pwa` (Service Worker con `navigateFallbackDenylist` para `/privacy.html`, iconos PNG iOS `apple-touch-icon.png` 180×180 y 192/512).
- **Tests**: Vitest (`src/domain/envelopes.test.ts`, aritmética en céntimos enteros).
- **Despliegue estático**: Cloudflare Workers Static Assets (`wrangler.jsonc`). También compatible con Vercel o GitHub Pages (`VITE_BASE_PATH`).
- **Privacidad**: sin servidor propio, sin *client secret* y sin analítica. Política pública en [`public/privacy.html`](public/privacy.html) (`/privacy.html`).

### Estructura del proyecto

```text
sobres-personal-template/
├── .github/workflows/
│   └── sync-readme.yml          # Sync opcional de README a Segundo Cerebro
├── docs/specs/
│   └── SPEC-01-sobres-personal-template.md
├── public/                      # Iconos PWA (PNG 180/192/512), favicon y privacy.html
├── src/
│   ├── api/
│   │   ├── googleAuth.ts        # GIS Token Model, token solo en memoria y renovación
│   │   ├── sheetProvisioner.ts  # Búsqueda/creación en Drive v3 + seed de plantilla
│   │   └── sheetsClient.ts      # CRUD Sheets v4 (batchGet, append, update, deleteDimension)
│   ├── domain/
│   │   ├── envelopes.ts         # Cálculo de sobres, huchas y conciliación (céntimos)
│   │   ├── envelopes.test.ts    # Tests unitarios Vitest
│   │   ├── normalize.ts         # Normalización sin tildes, UUID v4 y helpers
│   │   └── presets.ts           # Plantillas iniciales y seed del Modo Demo
│   ├── store/
│   │   └── appStore.ts          # Estado unificado para Modo Demo y Google Sheets
│   ├── components/              # Onboarding y vistas reutilizadas de gestor-sobres-familiar
│   ├── types/finance.ts
│   ├── utils/                   # Formateo y atajos frecuentes
│   ├── App.tsx
│   └── styles.css
├── .env.example                 # Solo VITE_GOOGLE_CLIENT_ID
├── index.html                   # Script GIS (accounts.google.com/gsi/client)
├── vite.config.ts               # vite-plugin-pwa + navigateFallbackDenylist
└── wrangler.jsonc               # Configuración Cloudflare Workers Static Assets
```

---

## Estructura de Google Sheets (en el Drive de cada usuario)

- **`Movimientos` (`A:O`)**: `id`, `created_at`, `fecha`, `ciclo`, `tipo`, `importe`, `concepto`, `categoria`, `subcategoria`, `pagado_por`, `medio_pago`, `adelantado_bolsillo`, `notas`, `registrado_por_email`, `sobre_ajustado`.
- **`Categorias` (`A:F`)**: `nombre`, `tipo_aplicable` (`gasto` | `ahorro`), `presupuesto_mensual`, `es_sobre_fisico`, `activa`, `orden`.
- **`Configuracion` (`A:C`)**: `clave`, `valor`, `activo`:
  - `modo_pareja` (`TRUE` | `FALSE`)
  - `usar_efectivo_fisico` (`TRUE` | `FALSE`)
  - `usar_notas` (`TRUE` | `FALSE`)
  - `persona_1`, `persona_2` (nombres visibles en modo pareja)
  - `moneda` (por defecto `EUR`)
  - `medio_pago` (filas múltiples: `Tarjeta`, `Efectivo`, `Bizum`, `Transferencia`, etc.)
- **`Notas` (`A:H`)**: `id`, `created_at`, `updated_at`, `tipo` (`nota` | `tareas` | `compra`), `titulo`, `contenido`, `fijada`, `actualizado_por`.

---

## Desarrollo local

```bash
npm install
cp .env.example .env   # Solo necesario para probar Google OAuth real
npm test               # Vitest (7/7)
npm run build          # tsc + vite build -> dist/
npm run dev            # http://localhost:5173 (o --port 5174)
```

---

## Despliegue y Google Cloud Console

### 1. Cloudflare Workers Static Assets
1. Conecta el repositorio de GitHub en **Workers & Pages → Create application → Connect GitHub**.
2. En **Build configuration**:
   - **Build command:**
     ```bash
     VITE_GOOGLE_CLIENT_ID=<TU_CLIENT_ID>.apps.googleusercontent.com npm run build
     ```
     *(Al ser un Client ID público que Vite incrusta en compilación, definirlo en `Build command` evita confusiones con las variables de runtime.)*
   - **Deploy command:** `npx wrangler deploy` (usa [`wrangler.jsonc`](wrangler.jsonc) con `assets.directory: "./dist"` y fallback SPA).
3. Verifica que **Cloudflare Access** esté desactivado en **Settings → Domains & Routes** para que el enlace sea público.

### 2. Google Cloud Console (`VITE_GOOGLE_CLIENT_ID`)
1. Crea un proyecto separado de otras apps y habilita **Google Drive API** y **Google Sheets API**.
2. En **Google Auth Platform → Información de marca**:
   - Nombre de la app y correo de soporte.
   - Página principal: tu URL de Cloudflare (ej. `https://sobres-familiar-template.<subdominio>.workers.dev`).
   - Política de Privacidad: `https://sobres-familiar-template.<subdominio>.workers.dev/privacy.html`.
   - Dominio autorizado: `<subdominio>.workers.dev`.
   - *No subas logotipo* si no quieres enviar la app a verificación de marca.
3. En **Google Auth Platform → Clientes → Crear cliente OAuth (Aplicación web)**:
   - **Orígenes autorizados de JavaScript:** `http://localhost:5174` y tu URL HTTPS final (sin `/` final).
   - **URIs de redirección autorizados:** vacío (no se usa con el modelo de token de GIS).
   - **Nunca** incluyas el *client secret* en el frontend ni en Git.
4. En **Google Auth Platform → Audiencia**:
   - En modo **Testing** (hasta 100 usuarios sin pantalla de aviso), añade los Gmail de amigos/familiares en *Usuarios de prueba*.
   - Para abrirlo a cualquiera, pulsa **Publicar la aplicación**.
