# Chart — sobres-personal-template

- **Tipo:** Web app (PWA instalable en iOS/Android)
- **Stack:** React 18, TypeScript, Vite, `vite-plugin-pwa`, Vitest
- **Marca / Paleta:** Heredada de `gestor-sobres-familiar` (`--primary: #0b6e5c`, fondo `--bg: #f3f7f6`, fuente de sistema).
- **Tareas principales:**
  1. Conectar con Google Drive (`drive.file`) o probar en Modo Demo y elegir plantilla en 1 paso.
  2. Registrar un movimiento y consultar sobres mensuales / huchas en segundos con una mano.

## Accepted (Waivers)

- `template-punctuation` (`EnvelopesPanel.tsx:246`, `MovementRow.tsx:32`): separador `·` heredado de `gestor-sobres-familiar` para mantener la fila compacta y legible en pantallas móviles de `375px`.
