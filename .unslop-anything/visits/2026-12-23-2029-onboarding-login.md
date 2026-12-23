Dr. Unslopovich's diagnosis
Verdict: El núcleo heredado ya funciona bien, pero las pantallas nuevas hablaban en jerga técnica (`drive.file`), mezclaban hexadecimales sueltos y permitían desvincular la hoja con un toque accidental.
Stack: React 18, TypeScript, Vite, vite-plugin-pwa (web app / PWA móvil)
Reviewed: Login, OnboardingView, banner de reconexión y tarjeta Ajustes activos (desde código + detector estático; capturas no perfiladas).
Score: ~20/24 -> ~22/24 Discharged  Task path 3->4 · Truth 4->4 · Native fit ~3->4 · States ~3->4 · Access ~4->4 · Specificity 3->3
Performance: Not profiled.

Fixed (Light treatment)
- `src/styles.css:1511-1641` -> Sustituidos hexadecimales sueltos por tokens de `:root` (`--border`, `--surface`, `--primary-tint`, `--primary-soft`, `--warn-bg`, `--warn-border`, `--warn-text`, `--surface-subtle`), añadido `:hover` condicional `@media (hover: hover)`, `:focus-visible`, `flex-wrap: wrap` en `.reconnect-banner` y espaciado más compacto en `.preset-card` para `375px`.
- `src/App.tsx:555-558` -> Eliminada la jerga `drive.file` en la pantalla de inicio para usuarios no técnicos.
- `src/App.tsx:660-688` -> El botón `Re-crear hoja` pasa a `Cambiar de hoja` con confirmación inline explicando que no borra la hoja de Google Drive.
- `src/components/OnboardingView.tsx:28-33` -> Copys acortados para que las 3 plantillas y el CTA quepan mejor en móvil.

Waived
- `template-punctuation` (`EnvelopesPanel.tsx:246`, `MovementRow.tsx:32`) kept because mantiene la compacidad visual de las filas heredadas de `gestor-sobres-familiar` en `375px`, recorded in `.unslop-anything/chart.md`.

Worth keeping
- `<dialog>` nativo con `showModal()` y restauración de foco en edición de movimientos y categorías.
- Inputs a `16px` (`1rem`), targets táctiles `>= 44px`, `:focus-visible` global y `prefers-reduced-motion: reduce`.
- Cálculos en céntimos enteros en `src/domain/envelopes.ts` con tests en Vitest.

Not checked
- Performance / Core Web Vitals no perfilados.
- Capturas visuales en Light/Dark y zoom 200% no generadas en esta sesión (validado sobre código, `record.js --check`, `detect.js`, Vitest y `vite build`).

Rewritten
- `src/App.tsx:557` "Sin servidores ni intermediarios. La app crea un Google Sheet en tu cuenta con permiso mínimo (drive.file) para que solo tú tengas tus datos." -> "Sin servidores ni suscripciones. La app crea un Google Sheet en tu cuenta y solo accede a esa hoja para que únicamente tú veas tus datos." (jerga técnica)
- `src/App.tsx:662` "Re-crear hoja" -> "Cambiar de hoja" (claridad + confirmación inline)
- `src/components/OnboardingView.tsx:31` "Prueba cualquiera de las 3 plantillas con datos de ejemplo en memoria." -> "Prueba una plantilla con datos de ejemplo en memoria." (concisión móvil)
- `src/components/OnboardingView.tsx:32` "Crearemos la hoja «Gestor Sobres Personal» en tu Google Drive con estas categorías. Luego podrás cambiarlo cuando quieras." -> "Crearemos la hoja «Gestor Sobres Personal» en tu Drive con estas categorías." (concisión móvil)

Task path 3 -> 4
Truth 4 -> 4
Native fit 3 -> 4
States and input 3 -> 4
Access 4 -> 4
Specificity 3 -> 3
