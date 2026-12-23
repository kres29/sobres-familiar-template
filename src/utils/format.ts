export function formatCurrency(
  val: string | number,
  currency = "EUR"
): string {
  const num = typeof val === "string" ? Number(val) : val;
  if (Number.isNaN(num)) return `${val} €`;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(num);
}

export function currentCycleIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function shiftCycle(cycle: string, deltaMonths: number): string {
  const [yStr, mStr] = cycle.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return currentCycleIso();
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export function formatCycleLabel(cycle: string): string {
  const [yStr, mStr] = cycle.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return cycle;
  return `${MONTH_NAMES_ES[m - 1]} ${y}`;
}
