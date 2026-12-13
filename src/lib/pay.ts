export type Kind = "solo" | "pareja" | "grupo";
export type Fees = Record<Kind, number>;
export type FeeMode = "persona" | "rutina";

export type PaymentRow = {
  id: string;
  entry_id: string;
  amount: number;
  currency: string;
  status: "revision" | "verificado" | "rechazado";
};

export type EntryLike = { id: string; members: number; discount: number };

export const KINDS: Kind[] = ["solo", "pareja", "grupo"];
export const KIND_LABEL: Record<Kind, string> = { solo: "Solista", pareja: "Pareja", grupo: "Grupo" };

/** Personas que cuentan para el cobro: solo 1, pareja 2, grupo = members. */
export function membersOf(kind: Kind, members: number): number {
  if (kind === "solo") return 1;
  if (kind === "pareja") return 2;
  return Math.max(1, members);
}

export function dueFor(kind: Kind, members: number, fees: Fees, mode: FeeMode, discount: number): number {
  const unit = Number(fees[kind] ?? 0);
  const gross = mode === "persona" ? unit * membersOf(kind, members) : unit;
  return Math.max(0, gross - (discount || 0));
}

export type PayStatus = "pagado" | "parcial" | "revision" | "pendiente";

export function payState(due: number, payments: PaymentRow[]) {
  const paid = payments.filter((p) => p.status === "verificado").reduce((s, p) => s + Number(p.amount), 0);
  const review = payments.filter((p) => p.status === "revision").reduce((s, p) => s + Number(p.amount), 0);
  const balance = Math.max(0, due - paid);
  let state: PayStatus;
  if (due > 0 && paid >= due) state = "pagado";
  else if (due === 0 && payments.length === 0) state = "pagado";
  else if (review > 0) state = "revision";
  else if (paid > 0) state = "parcial";
  else state = "pendiente";
  return { due, paid, review, balance, state };
}

export function money(n: number, currency = "MXN") {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
}

export function todayISO(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function slugify(s: string) {
  return s
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 48) || "evento";
}
