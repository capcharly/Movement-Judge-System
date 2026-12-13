import type { } from "./pay";

export type ReceiptRead = {
  legible: boolean;
  amount: number | null;
  currency: string | null;
  date: string | null; // YYYY-MM-DD
  payee: string | null;
  reference: string | null;
  edited: boolean;
};

export type Declared = { amount: number; balance: number; currency: string; payee: string };
export type Reason = { k: string; a?: string };
export type Verdict = { ok: boolean; reasons: Reason[] };

const norm = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Reglas deterministas. La IA solo lee la imagen; esto decide. */
export function judgeReceipt(
  read: ReceiptRead,
  declared: Declared,
  opts: { today: string; knownReferences: string[] },
): Verdict {
  const reasons: Reason[] = [];
  if (!read.legible) reasons.push({ k: "ilegible" });
  if (read.amount == null) reasons.push({ k: "sin_monto" });
  else {
    if (Math.abs(read.amount - declared.amount) > 0.009) reasons.push({ k: "monto_distinto", a: String(read.amount) });
    if (declared.amount > declared.balance + 0.009) reasons.push({ k: "excede_saldo" });
  }
  if (read.currency && read.currency.toUpperCase() !== declared.currency.toUpperCase())
    reasons.push({ k: "moneda_distinta", a: read.currency });
  if (!read.date) reasons.push({ k: "sin_fecha" });
  else {
    if (read.date > opts.today) reasons.push({ k: "fecha_futura" });
    const age = (Date.parse(opts.today) - Date.parse(read.date)) / 86400000;
    if (age > 180) reasons.push({ k: "fecha_antigua" });
  }
  if (declared.payee) {
    const a = norm(read.payee), b = norm(declared.payee);
    if (!a || !(a.includes(b) || b.includes(a))) reasons.push({ k: "beneficiario_distinto", a: read.payee ?? "" });
  }
  if (read.edited) reasons.push({ k: "editado" });
  if (read.reference && opts.knownReferences.map(norm).includes(norm(read.reference)))
    reasons.push({ k: "referencia_duplicada", a: read.reference });
  return { ok: reasons.length === 0, reasons };
}

export const REASON_TEXT: Record<string, string> = {
  ilegible: "El comprobante no se lee con claridad.",
  sin_monto: "No se encontró el monto.",
  monto_distinto: "El monto del comprobante no coincide con el declarado.",
  excede_saldo: "El monto excede el saldo pendiente.",
  moneda_distinta: "La moneda no coincide con la del evento.",
  sin_fecha: "No se encontró la fecha.",
  fecha_futura: "La fecha es posterior a hoy.",
  fecha_antigua: "La fecha tiene más de 180 días.",
  beneficiario_distinto: "El beneficiario no coincide con el del evento.",
  editado: "El comprobante parece editado.",
  referencia_duplicada: "Esa referencia ya fue usada en otro pago.",
  lectura_fallida: "No se pudo leer el comprobante automáticamente.",
};
