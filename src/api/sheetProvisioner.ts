import { getPresetById } from "../domain/presets";
import type { PresetId } from "../types/finance";
import { authorizedFetch } from "./googleAuth";

export const SPREADSHEET_TITLE = "Gestor Sobres Personal";
export const SPREADSHEET_ID_STORAGE_KEY = "sobres_personal_spreadsheet_id";

export const SHEET_HEADERS = {
  Movimientos: [
    "id",
    "created_at",
    "fecha",
    "ciclo",
    "tipo",
    "importe",
    "concepto",
    "categoria",
    "subcategoria",
    "pagado_por",
    "medio_pago",
    "adelantado_bolsillo",
    "notas",
    "registrado_por_email",
    "sobre_ajustado",
  ],
  Categorias: [
    "nombre",
    "tipo_aplicable",
    "presupuesto_mensual",
    "es_sobre_fisico",
    "activa",
    "orden",
  ],
  Configuracion: ["clave", "valor", "activo"],
  Notas: [
    "id",
    "created_at",
    "updated_at",
    "tipo",
    "titulo",
    "contenido",
    "fijada",
    "actualizado_por",
  ],
} as const;

export function getStoredSpreadsheetId(): string | null {
  try {
    return localStorage.getItem(SPREADSHEET_ID_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeSpreadsheetId(id: string): void {
  try {
    localStorage.setItem(SPREADSHEET_ID_STORAGE_KEY, id);
  } catch {
    // Ignorar si localStorage no está disponible.
  }
}

export function clearStoredSpreadsheetId(): void {
  try {
    localStorage.removeItem(SPREADSHEET_ID_STORAGE_KEY);
  } catch {
    // Ignorar.
  }
}

export async function findExistingSpreadsheet(): Promise<string | null> {
  const storedId = getStoredSpreadsheetId();
  if (storedId) {
    const check = await authorizedFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(storedId)}?fields=id,trashed`
    );
    if (check.ok) {
      const meta = (await check.json()) as { id?: string; trashed?: boolean };
      if (meta.id && !meta.trashed) {
        return meta.id;
      }
    }
    clearStoredSpreadsheetId();
  }

  const query = encodeURIComponent(
    `name = '${SPREADSHEET_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  );
  const res = await authorizedFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`
  );
  if (!res.ok) {
    throw new Error("No se pudo buscar tu hoja de cálculo en Google Drive.");
  }
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  const found = data.files?.[0]?.id || null;
  if (found) {
    storeSpreadsheetId(found);
  }
  return found;
}

export async function provisionSpreadsheet(
  presetId: PresetId
): Promise<string> {
  const preset = getPresetById(presetId);

  const createRes = await authorizedFetch(
    "https://sheets.googleapis.com/v4/spreadsheets",
    {
      method: "POST",
      body: JSON.stringify({
        properties: { title: SPREADSHEET_TITLE, locale: "es_ES" },
        sheets: [
          { properties: { title: "Movimientos", index: 0, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: "Categorias", index: 1, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: "Configuracion", index: 2, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: "Notas", index: 3, gridProperties: { frozenRowCount: 1 } } },
        ],
      }),
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`No se pudo crear el Google Sheet en tu Drive: ${errText}`);
  }

  const created = (await createRes.json()) as { spreadsheetId: string };
  const spreadsheetId = created.spreadsheetId;

  const configRows: Array<[string, string, string]> = [
    ["moneda", preset.config.currency, "TRUE"],
    ["modo_pareja", preset.config.flags.modo_pareja ? "TRUE" : "FALSE", "TRUE"],
    [
      "usar_efectivo_fisico",
      preset.config.flags.usar_efectivo_fisico ? "TRUE" : "FALSE",
      "TRUE",
    ],
    ["usar_notas", preset.config.flags.usar_notas ? "TRUE" : "FALSE", "TRUE"],
    ["persona_1", preset.config.partner_names[0], "TRUE"],
    ["persona_2", preset.config.partner_names[1], "TRUE"],
    ...preset.config.payment_methods.map(
      (pm): [string, string, string] => ["medio_pago", pm, "TRUE"]
    ),
  ];

  const categoryRows = preset.categories.map((c) => [
    c.name,
    c.applicable_type,
    c.monthly_budget,
    c.is_physical_envelope ? "TRUE" : "FALSE",
    c.active ? "TRUE" : "FALSE",
    String(c.order),
  ]);

  const seedRes = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "USER_ENTERED",
        data: [
          {
            range: "Movimientos!A1:O1",
            values: [[...SHEET_HEADERS.Movimientos]],
          },
          {
            range: `Categorias!A1:F${1 + categoryRows.length}`,
            values: [[...SHEET_HEADERS.Categorias], ...categoryRows],
          },
          {
            range: `Configuracion!A1:C${1 + configRows.length}`,
            values: [[...SHEET_HEADERS.Configuracion], ...configRows],
          },
          {
            range: "Notas!A1:H1",
            values: [[...SHEET_HEADERS.Notas]],
          },
        ],
      }),
    }
  );

  if (!seedRes.ok) {
    throw new Error(
      "Se creó la hoja pero falló la escritura de las cabeceras y plantilla inicial."
    );
  }

  storeSpreadsheetId(spreadsheetId);
  return spreadsheetId;
}
