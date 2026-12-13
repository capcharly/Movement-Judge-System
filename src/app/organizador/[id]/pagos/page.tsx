import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/guard";
import { dueFor, money, payState, type Fees, type Kind, type PaymentRow } from "@/lib/pay";
import { REASON_TEXT } from "@/lib/rules";
import { updateBilling, addManualPayment, setPaymentStatus, reverifyPayment, deletePayment } from "../../actions";

export const dynamic = "force-dynamic";
type Reason = { k: string; a?: string };

export default async function Pagos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireStaff(id);
  const { data: ev } = await sb.from("events").select("*").eq("id", id).maybeSingle();
  if (!ev) notFound();
  const fees = ev.fees as Fees;
  const { data: entries } = await sb.from("entries").select("id,name,members,discount, categories(name,kind)").eq("event_id", id);
  const { data: pays } = await sb.from("payments").select("*").eq("event_id", id).order("created_at", { ascending: false });
  const rows = (entries ?? []).map((en) => {
    const cat = en.categories as unknown as { name: string; kind: Kind };
    const mine = (pays ?? []).filter((p) => p.entry_id === en.id) as PaymentRow[];
    return { en, cat, s: payState(dueFor(cat.kind, en.members, fees, ev.fee_mode, en.discount), mine) };
  });
  const tot = rows.reduce((a, r) => ({ due: a.due + r.s.due, paid: a.paid + r.s.paid }), { due: 0, paid: 0 });
  const queue = (pays ?? []).filter((p) => p.status === "revision");
  const nameOf = (eid: string) => entries?.find((e) => e.id === eid)?.name ?? "—";

  return (
    <>
      <h1>Pagos · {ev.name}</h1>
      <p><Link href={`/organizador/${id}`}>← Evento</Link></p>
      <div className="card">Por cobrar {money(tot.due, ev.currency)} · Cobrado {money(tot.paid, ev.currency)} · Pendiente {money(tot.due - tot.paid, ev.currency)}</div>

      <form action={updateBilling} className="card">
        <h2>Cuotas</h2><input type="hidden" name="event_id" value={id} />
        <div className="row">
          <div><label>Solista</label><input name="solo" type="number" step="0.01" defaultValue={fees.solo} /></div>
          <div><label>Pareja</label><input name="pareja" type="number" step="0.01" defaultValue={fees.pareja} /></div>
          <div><label>Grupo</label><input name="grupo" type="number" step="0.01" defaultValue={fees.grupo} /></div>
          <div><label>Cobro</label><select name="fee_mode" defaultValue={ev.fee_mode}><option value="persona">Por persona</option><option value="rutina">Por rutina</option></select></div>
          <div><label>Moneda</label><select name="currency" defaultValue={ev.currency}><option>MXN</option><option>USD</option><option>EUR</option></select></div>
        </div>
        <div className="row"><div><label>Beneficiario (nombre en el comprobante)</label><input name="payee" defaultValue={ev.payee} /></div>
          <div><label><input type="checkbox" name="pay_gate" defaultChecked={ev.pay_gate} style={{ width: "auto" }} /> Exigir pago para competir</label></div>
          <button>Guardar cuotas</button></div>
      </form>

      {queue.length > 0 && (
        <div className="card"><h2>En revisión ({queue.length})</h2>
          {queue.map((p) => (
            <div key={p.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
              <b>{nameOf(p.entry_id)}</b> · {money(Number(p.amount), p.currency)} {p.receipt_path && <a href={`/comprobante/${p.id}`} target="_blank">ver comprobante</a>}
              {(p.reasons as Reason[] | null)?.map((r, i) => <div key={i} className="err">• {REASON_TEXT[r.k] ?? r.k}{r.a ? ` (${r.a})` : ""}</div>)}
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                {(["verificado", "rechazado"] as const).map((st) => (
                  <form key={st} action={setPaymentStatus}><input type="hidden" name="event_id" value={id} /><input type="hidden" name="payment_id" value={p.id} /><input type="hidden" name="status" value={st} /><button className={st === "rechazado" ? "ghost" : ""}>{st === "verificado" ? "Aprobar" : "Rechazar"}</button></form>
                ))}
                {p.receipt_path && <form action={reverifyPayment}><input type="hidden" name="event_id" value={id} /><input type="hidden" name="payment_id" value={p.id} /><button className="ghost">Reverificar con IA</button></form>}
              </div>
            </div>
          ))}
        </div>
      )}

      <form action={addManualPayment} className="card row">
        <input type="hidden" name="event_id" value={id} />
        <div><label>Registrar pago manual</label><select name="entry_id" required>{entries?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
        <div><label>Monto</label><input name="amount" type="number" step="0.01" min="0.01" required /></div>
        <div><label>Método</label><select name="method"><option>efectivo</option><option>transferencia</option><option>tarjeta</option></select></div>
        <div><label>Fecha</label><input name="paid_on" type="date" /></div>
        <button>Registrar</button>
      </form>

      <div className="card"><h2>Inscripciones</h2>
        <table><thead><tr><th>Inscrito</th><th>Categoría</th><th>Total</th><th>Pagado</th><th>Saldo</th><th>Estado</th></tr></thead><tbody>
          {rows.map(({ en, cat, s }) => (
            <tr key={en.id}><td>{en.name}</td><td>{cat.name}</td><td>{money(s.due, ev.currency)}</td><td>{money(s.paid, ev.currency)}</td><td>{money(s.balance, ev.currency)}</td><td><span className={`pill ${s.state}`}>{s.state}</span></td></tr>
          ))}
        </tbody></table>
      </div>

      <div className="card"><h2>Historial</h2>
        <table><tbody>{pays?.map((p) => (
          <tr key={p.id}><td>{nameOf(p.entry_id)}</td><td>{money(Number(p.amount), p.currency)}</td><td>{p.source}</td><td><span className={`pill ${p.status}`}>{p.status}</span></td>
            <td><form action={deletePayment}><input type="hidden" name="event_id" value={id} /><input type="hidden" name="payment_id" value={p.id} /><button className="ghost">Borrar</button></form></td></tr>
        ))}</tbody></table>
      </div>
    </>
  );
}
