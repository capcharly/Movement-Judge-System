import "server-only";
import { supabaseAdmin } from "./supabase/server";
import { judgeReceipt, type ReceiptRead } from "./rules";
import { dueFor, todayISO, type Kind } from "./pay";

const PROMPT = `Eres un lector de comprobantes de pago bancarios. Lee la imagen y responde SOLO un JSON con:
{"legible":bool,"amount":number|null,"currency":"MXN"|"USD"|...|null,"date":"YYYY-MM-DD"|null,"payee":string|null,"reference":string|null,"edited":bool}
"edited" es true solo si ves señales claras de manipulación. No inventes datos que no se vean.`;

export async function readReceipt(bytes: Uint8Array, mime: string): Promise<ReceiptRead> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 400,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mime, data: Buffer.from(bytes).toString("base64") } },
          { type: "text", text: PROMPT },
        ],
      }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const j = await res.json();
  const text: string = j.content?.[0]?.text ?? "";
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("sin JSON");
  return JSON.parse(m[0]) as ReceiptRead;
}

/** Verifica un pago con comprobante. Corre con service role: el cliente nunca decide. */
export async function verifyPayment(paymentId: string) {
  const db = supabaseAdmin();
  const { data: p } = await db.from("payments").select("*").eq("id", paymentId).single();
  if (!p || !p.receipt_path) return;
  const { data: ev } = await db.from("events").select("*").eq("id", p.event_id).single();
  const { data: entry } = await db.from("entries").select("*, categories(kind)").eq("id", p.entry_id).single();
  if (!ev || !entry) return;

  try {
    const file = await db.storage.from("receipts").download(p.receipt_path);
    if (file.error || !file.data) throw new Error("descarga");
    const mime = file.data.type || "image/jpeg";
    const read = await readReceipt(new Uint8Array(await file.data.arrayBuffer()), mime);

    const { data: others } = await db.from("payments").select("reference")
      .eq("event_id", p.event_id).neq("id", p.id).not("reference", "is", null);
    const { data: peers } = await db.from("payments").select("amount,status")
      .eq("entry_id", p.entry_id).neq("id", p.id);

    const kind = (entry.categories as { kind: Kind }).kind;
    const due = dueFor(kind, entry.members, ev.fees, ev.fee_mode, entry.discount);
    const paid = (peers ?? []).filter((x) => x.status === "verificado").reduce((s, x) => s + Number(x.amount), 0);

    const verdict = judgeReceipt(
      read,
      { amount: Number(p.amount), balance: Math.max(0, due - paid), currency: ev.currency, payee: ev.payee },
      { today: todayISO(), knownReferences: (others ?? []).map((o) => o.reference as string) },
    );
    await db.from("payments").update({
      ai: read,
      reasons: verdict.reasons,
      reference: read.reference ?? p.reference,
      paid_on: read.date ?? p.paid_on,
      status: verdict.ok ? "verificado" : "revision",
      verified_by: verdict.ok ? "auto" : null,
    }).eq("id", p.id);
  } catch {
    await db.from("payments").update({ reasons: [{ k: "lectura_fallida" }], status: "revision" }).eq("id", p.id);
  }
}
