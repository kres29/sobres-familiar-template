export type MovementType = "gasto" | "ahorro";
export type CategoryApplicableType = MovementType;
export type Person = string;

export interface AuthUser {
  email: string;
  name: string;
  person: Person;
  picture?: string;
}

export interface FeatureFlags {
  modo_pareja: boolean;
  usar_efectivo_fisico: boolean;
  usar_notas: boolean;
}

export interface AppConfig {
  currency: string;
  payment_methods: string[];
  partner_names: [string, string];
  flags: FeatureFlags;
}

export interface CategoryConfig {
  name: string;
  applicable_type: CategoryApplicableType | string;
  monthly_budget: string;
  is_physical_envelope: boolean;
  active: boolean;
  order: number;
}

export interface CategoryUpsertPayload {
  name: string;
  applicable_type: CategoryApplicableType;
  monthly_budget: number;
  is_physical_envelope: boolean;
  active: boolean;
  order: number;
}

export interface CatalogsResponse {
  categories: CategoryConfig[];
  payment_methods: string[];
  currency: string;
}

export interface MovementCreatePayload {
  fecha: string;
  tipo: MovementType;
  importe: number;
  concepto: string;
  categoria: string;
  subcategoria?: string | null;
  pagado_por: Person;
  medio_pago: string;
  adelantado_bolsillo: boolean;
  notas?: string | null;
}

export interface MovementItem extends MovementCreatePayload {
  id: string;
  created_at: string;
  ciclo: string;
  registrado_por_email: string;
  sobre_ajustado?: boolean;
}

export interface PendingEnvelopeAdjustment {
  movement_id: string;
  fecha: string;
  ciclo: string;
  concepto: string;
  categoria: string;
  importe: number;
  pagado_por: Person;
  medio_pago: string;
  adelantado_bolsillo: boolean;
}

export interface EnvelopeStatus {
  category: string;
  cycle: string;
  monthly_budget: string;
  spent_in_cycle: string;
  remaining_in_cycle: string;
  is_physical_envelope: boolean;
  physical_action_required: boolean;
  physical_action_message: string | null;
}

export interface MovementCreatedResponse {
  movement: MovementItem;
  envelope_status: EnvelopeStatus | null;
}

export interface CycleEnvelopesSummary {
  cycle: string;
  total_budget: string;
  total_spent: string;
  total_remaining: string;
  total_savings: string;
  envelopes: EnvelopeStatus[];
}

export interface SavingsJarStatus {
  category: string;
  accumulated_balance: string;
  total_contributed: string;
  total_spent: string;
  is_physical_envelope: boolean;
}

export interface SavingsJarsSummary {
  total_accumulated: string;
  total_contributed: string;
  total_spent: string;
  jars: SavingsJarStatus[];
}

export interface HistoryFilters {
  search: string;
  cycle: string;
  tipo: "all" | MovementType;
  person: "all" | Person;
  category: string;
}

export type NoteType = "nota" | "tareas" | "compra";

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteCreatePayload {
  tipo: NoteType;
  titulo: string;
  contenido: string;
  items: ChecklistItem[];
  fijada: boolean;
}

export interface NoteItem extends NoteCreatePayload {
  id: string;
  created_at: string;
  updated_at: string;
  actualizado_por: string;
}

export type PresetId = "personal" | "huchas" | "pareja";
