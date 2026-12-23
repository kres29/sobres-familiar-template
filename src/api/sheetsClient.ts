import { normalizeText, parseBool } from "../domain/normalize";
import type {
  AppConfig,
  CategoryConfig,
  ChecklistItem,
  MovementItem,
  MovementType,
  NoteItem,
  NoteType,
} from "../types/finance";
import { authorizedFetch } from "./googleAuth";

export interface SheetMetadataMap {
  [sheetTitle: string]: number;
}

export interface SheetWorkspaceSnapshot {
  config: AppConfig;
  categories: CategoryConfig[];
  movements: MovementItem[];
  notes: NoteItem[];
  sheetIds: SheetMetadataMap;
  movementRowById: Map<string, number>;
  categoryRowByKey: Map<string, number>;
  noteRowById: Map<string, number>;
}

const DEFAULT_CONFIG: AppConfig = {
  currency: "EUR",
  payment_methods: ["Tarjeta", "Efectivo", "Bizum", "Transferencia"],
  partner_names: ["Yo", "Pareja"],
  flags: {
    modo_pareja: false,
    usar_efectivo_fisico: false,
    usar_notas: true,
  },
};

function encodeNoteContent(note: NoteItem): string {
  if (note.tipo === "nota") return note.contenido || "";
  return JSON.stringify(note.items || []);
}

function decodeNoteContent(
  tipo: NoteType,
  raw: string
): { contenido: string; items: ChecklistItem[] } {
  if (tipo === "nota") {
    return { contenido: raw || "", items: [] };
  }
  const text = (raw || "").trim();
  if (!text) return { contenido: "", items: [] };
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      const items = parsed
        .filter((it) => it && typeof it.text === "string")
        .map((it, idx) => ({
          id: String(it.id || `item-${idx}`),
          text: String(it.text),
          done: Boolean(it.done),
        }));
      return { contenido: "", items };
    }
  } catch {
    // Fallback si alguien escribió líneas en Google Sheets directamente.
  }
  const fallbackItems = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const done = /^\[(x|X)\]\s*/.test(line);
      return {
        id: `line-${idx}`,
        text: line.replace(/^\[( |x|X)\]\s*/, ""),
        done,
      };
    });
  return { contenido: "", items: fallbackItems };
}

function movementToRow(m: MovementItem): string[] {
  return [
    m.id,
    m.created_at,
    m.fecha,
    m.ciclo,
    m.tipo,
    m.importe.toFixed(2),
    m.concepto,
    m.categoria,
    m.subcategoria || "",
    m.pagado_por,
    m.medio_pago,
    m.adelantado_bolsillo ? "TRUE" : "FALSE",
    m.notas || "",
    m.registrado_por_email,
    m.sobre_ajustado ? "TRUE" : "FALSE",
  ];
}

function categoryToRow(c: CategoryConfig): string[] {
  return [
    c.name,
    c.applicable_type,
    Number(c.monthly_budget || 0).toFixed(2),
    c.is_physical_envelope ? "TRUE" : "FALSE",
    c.active ? "TRUE" : "FALSE",
    String(c.order),
  ];
}

function noteToRow(n: NoteItem): string[] {
  return [
    n.id,
    n.created_at,
    n.updated_at,
    n.tipo,
    n.titulo,
    encodeNoteContent(n),
    n.fijada ? "TRUE" : "FALSE",
    n.actualizado_por,
  ];
}

export async function fetchSheetIds(
  spreadsheetId: string
): Promise<SheetMetadataMap> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`
  );
  if (!res.ok) {
    throw new Error("No se pudieron leer las pestañas del Google Sheet.");
  }
  const data = (await res.json()) as {
    sheets?: Array<{ properties: { sheetId: number; title: string } }>;
  };
  const map: SheetMetadataMap = {};
  for (const s of data.sheets || []) {
    map[s.properties.title] = s.properties.sheetId;
  }
  return map;
}

export async function batchGetAll(
  spreadsheetId: string
): Promise<SheetWorkspaceSnapshot> {
  const ranges = [
    "Movimientos!A2:O",
    "Categorias!A2:F",
    "Configuracion!A2:C",
    "Notas!A2:H",
  ]
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join("&");

  const [valuesRes, sheetIds] = await Promise.all([
    authorizedFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${ranges}`
    ),
    fetchSheetIds(spreadsheetId),
  ]);

  if (!valuesRes.ok) {
    throw new Error("No se pudieron leer los datos de Google Sheets.");
  }

  const payload = (await valuesRes.json()) as {
    valueRanges?: Array<{ values?: string[][] }>;
  };
  const [movRows = [], catRows = [], cfgRows = [], noteRows = []] = (
    payload.valueRanges || []
  ).map((vr) => vr.values || []);

  // Movimientos
  const movements: MovementItem[] = [];
  const movementRowById = new Map<string, number>();
  movRows.forEach((row, idx) => {
    const id = (row[0] || "").trim();
    if (!id) return;
    const rowNumber = idx + 2;
    movementRowById.set(id, rowNumber);
    const tipoRaw = normalizeText(row[4] || "gasto");
    const tipo: MovementType = tipoRaw === "ahorro" ? "ahorro" : "gasto";
    movements.push({
      id,
      created_at: row[1] || "",
      fecha: row[2] || "",
      ciclo: row[3] || (row[2] || "").slice(0, 7),
      tipo,
      importe: Number(String(row[5] || "0").replace(",", ".")) || 0,
      concepto: row[6] || "",
      categoria: row[7] || "",
      subcategoria: row[8] || null,
      pagado_por: row[9] || "Yo",
      medio_pago: row[10] || "Tarjeta",
      adelantado_bolsillo: parseBool(row[11]),
      notas: row[12] || null,
      registrado_por_email: row[13] || "",
      sobre_ajustado: parseBool(row[14]),
    });
  });

  // Categorias
  const categories: CategoryConfig[] = [];
  const categoryRowByKey = new Map<string, number>();
  catRows.forEach((row, idx) => {
    const name = (row[0] || "").trim();
    if (!name) return;
    categoryRowByKey.set(name.toLowerCase(), idx + 2);
    const rawType = normalizeText(row[1] || "gasto");
    categories.push({
      name,
      applicable_type: rawType === "ahorro" ? "ahorro" : "gasto",
      monthly_budget: (
        Number(String(row[2] || "0").replace(",", ".")) || 0
      ).toFixed(2),
      is_physical_envelope: parseBool(row[3]),
      active: row[4] === undefined || row[4] === "" ? true : parseBool(row[4]),
      order: Number.parseInt(row[5] || "99", 10) || 99,
    });
  });
  categories.sort((a, b) => a.order - b.order);

  // Configuracion
  const paymentMethods: string[] = [];
  let currency = DEFAULT_CONFIG.currency;
  const flags = { ...DEFAULT_CONFIG.flags };
  const partnerNames: [string, string] = [...DEFAULT_CONFIG.partner_names];

  for (const row of cfgRows) {
    const key = normalizeText(row[0] || "");
    const value = (row[1] || "").trim();
    const active = row[2] === undefined || row[2] === "" ? true : parseBool(row[2]);
    if (!key || !active) continue;
    if (key === "moneda" && value) currency = value;
    else if (key === "medio_pago" && value) paymentMethods.push(value);
    else if (key === "modo_pareja") flags.modo_pareja = parseBool(value);
    else if (key === "usar_efectivo_fisico")
      flags.usar_efectivo_fisico = parseBool(value);
    else if (key === "usar_notas") flags.usar_notas = parseBool(value);
    else if (key === "persona_1" && value) partnerNames[0] = value;
    else if (key === "persona_2" && value) partnerNames[1] = value;
  }

  const config: AppConfig = {
    currency,
    payment_methods:
      paymentMethods.length > 0 ? paymentMethods : DEFAULT_CONFIG.payment_methods,
    partner_names: partnerNames,
    flags,
  };

  // Notas
  const notes: NoteItem[] = [];
  const noteRowById = new Map<string, number>();
  noteRows.forEach((row, idx) => {
    const id = (row[0] || "").trim();
    if (!id) return;
    noteRowById.set(id, idx + 2);
    const tipoRaw = normalizeText(row[3] || "nota");
    const tipo: NoteType =
      tipoRaw === "compra" ? "compra" : tipoRaw === "tareas" ? "tareas" : "nota";
    const decoded = decodeNoteContent(tipo, row[5] || "");
    notes.push({
      id,
      created_at: row[1] || "",
      updated_at: row[2] || "",
      tipo,
      titulo: row[4] || "",
      contenido: decoded.contenido,
      items: decoded.items,
      fijada: parseBool(row[6]),
      actualizado_por: row[7] || "",
    });
  });

  return {
    config,
    categories,
    movements,
    notes,
    sheetIds,
    movementRowById,
    categoryRowByKey,
    noteRowById,
  };
}

export async function appendMovementRow(
  spreadsheetId: string,
  movement: MovementItem
): Promise<void> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Movimientos!A:O:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [movementToRow(movement)] }),
    }
  );
  if (!res.ok) throw new Error("No se pudo guardar el movimiento en Google Sheets.");
}

export async function updateMovementRow(
  spreadsheetId: string,
  rowNumber: number,
  movement: MovementItem
): Promise<void> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Movimientos!A${rowNumber}:O${rowNumber}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [movementToRow(movement)] }),
    }
  );
  if (!res.ok) throw new Error("No se pudo actualizar el movimiento en Google Sheets.");
}

export async function deleteSheetRow(
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number
): Promise<void> {
  const startIndex = rowNumber - 1;
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: "POST",
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: "ROWS",
                startIndex,
                endIndex: startIndex + 1,
              },
            },
          },
        ],
      }),
    }
  );
  if (!res.ok) throw new Error("No se pudo eliminar la fila de Google Sheets.");
}

export async function appendCategoryRow(
  spreadsheetId: string,
  category: CategoryConfig
): Promise<void> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Categorias!A:F:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [categoryToRow(category)] }),
    }
  );
  if (!res.ok) throw new Error("No se pudo crear la categoría en Google Sheets.");
}

export async function updateCategoryRow(
  spreadsheetId: string,
  rowNumber: number,
  category: CategoryConfig
): Promise<void> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Categorias!A${rowNumber}:F${rowNumber}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [categoryToRow(category)] }),
    }
  );
  if (!res.ok) throw new Error("No se pudo actualizar la categoría en Google Sheets.");
}

export async function batchRenameCategoryInMovements(
  spreadsheetId: string,
  rowsToUpdate: number[],
  newCategoryName: string
): Promise<void> {
  if (rowsToUpdate.length === 0) return;
  const data = rowsToUpdate.map((rowNumber) => ({
    range: `Movimientos!H${rowNumber}`,
    values: [[newCategoryName]],
  }));
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "USER_ENTERED",
        data,
      }),
    }
  );
  if (!res.ok) {
    throw new Error(
      "Se actualizó la categoría pero falló el renombrado en lote de movimientos."
    );
  }
}

export async function appendNoteRow(
  spreadsheetId: string,
  note: NoteItem
): Promise<void> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Notas!A:H:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [noteToRow(note)] }),
    }
  );
  if (!res.ok) throw new Error("No se pudo guardar la nota en Google Sheets.");
}

export async function updateNoteRow(
  spreadsheetId: string,
  rowNumber: number,
  note: NoteItem
): Promise<void> {
  const res = await authorizedFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Notas!A${rowNumber}:H${rowNumber}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [noteToRow(note)] }),
    }
  );
  if (!res.ok) throw new Error("No se pudo actualizar la nota en Google Sheets.");
}
