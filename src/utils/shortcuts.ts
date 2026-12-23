import type {
  CategoryConfig,
  MovementItem,
  MovementType,
} from "../types/finance";
import { normalizeText } from "./format";

export interface ConceptShortcut {
  concepto: string;
  categoria: string;
  medioPago: string;
  count: number;
  lastSortKey: string;
}

export function buildConceptShortcuts(
  movements: MovementItem[],
  tipo: MovementType,
  validCategories: CategoryConfig[],
  validPaymentMethods: string[],
  limit = 6
): ConceptShortcut[] {
  const categoryByLower = new Map(
    validCategories.map((c) => [c.name.trim().toLowerCase(), c.name])
  );
  const paymentSet = new Set(validPaymentMethods);
  const grouped = new Map<string, ConceptShortcut>();

  for (const m of movements) {
    if (m.tipo !== tipo) continue;
    const concept = m.concepto.trim();
    if (!concept) continue;

    const matchedCategory = categoryByLower.get(m.categoria.trim().toLowerCase());
    if (!matchedCategory) continue;

    const key = normalizeText(concept);
    const sortKey = `${m.fecha}|${m.created_at}`;
    const payment = paymentSet.has(m.medio_pago)
      ? m.medio_pago
      : validPaymentMethods[0] || m.medio_pago;

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        concepto: concept,
        categoria: matchedCategory,
        medioPago: payment,
        count: 1,
        lastSortKey: sortKey,
      });
    } else {
      existing.count += 1;
      if (sortKey > existing.lastSortKey) {
        existing.concepto = concept;
        existing.categoria = matchedCategory;
        existing.medioPago = payment;
        existing.lastSortKey = sortKey;
      }
    }
  }

  return Array.from(grouped.values())
    .sort(
      (a, b) =>
        b.count - a.count || b.lastSortKey.localeCompare(a.lastSortKey)
    )
    .slice(0, limit);
}
