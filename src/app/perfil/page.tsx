import { requireUser } from "@/lib/guard";
import { dueFor, money, payState, KIND_LABEL, type Fees, type Kind, type PaymentRow } from "@/lib/pay";
import { REASON_TEXT } from "@/lib/rules";
import { saveProfile, linkEntry, unlinkEntry, uploadReceipt, withdrawReceipt } from "./actions";

export const dynamic = "force-dynamic";

type Reason = { k: string; a?: string };

export default async function Perfil() {
  const { sb, user } = await requireUser();
  const { data: me } = await sb.from("profiles").select("*").eq("id", user.id).single();
  const { data: links } = await sb.from("entry_members").select("entry_id").eq("user_id", user.id);
  const ids = (links ?? []).map((l) => l.entry_id);
  const { data: entries } = ids.length
    ? await sb.from("entries").select("*, categories(name,kind), events(name,currency,fees,fee_mode,payee)").in("id", ids)
    : { data: [] as never[] };
  const { data: pays } = ids.length
    ? await sb.from("payments").select("*").in("entry_id", ids).order("created_at", { ascending: false })
    : { data: [] as never[] };
  const { data: open } = await sb.from("entries").select("id,name, categories(name), events(name)").order("created_at", { ascending: false }).limit(60);

  return (
    <>
      <h1>Mi perfil</h1>
      <form action={saveProfile} className="card">
        <div className="row">
          <div><label>Nombre</label><input name="name" defaultValue={me?.name} /></div>
          <div><label>Teléfono</label><input name="phone" defaultValue={me?.phone} /></div>
          <div><label>Ciudad</label><input name="city" defaultValue={me?.city} /></div>
          <button>Guardar</button>
        </div>
        <p className="mut">{user.email}</p>
      </form>

      <h2>Mis inscripciones</h2>
      {!entries?.length && <p className="mut">Aún no estás vinculado a ninguna inscripción.</p>}
      {entries?.map((en) => {
        const ev = en.events as { name: string; currency: string; fees: Fees; fee_mode: "persona" | "rutina"; payee: string };
        const cat = en.categories as { name: string; kind: Kind };
        const mine = (pays ?? []).filter((p) => p.entry_id === en.id) as (PaymentRow & { id: string; receipt_path: string | null; reasons: Reason[] | null; verified_by: string | null })[];
        const s = payState(dueFor(cat.kind, en.members, ev.fees, ev.fee_mode, en.discount), mine);
        return (
          <div className="card" key={en.id}>
            <h2>{en.name} <span className="mut">· {cat.name} ({KIND_LABEL[cat.kind]}) · {ev.name}</span></h2>
            <p>Total {money(s.due, ev.currency)} · Pagado {money(s.paid, ev.currency)} · Saldo {money(s.balance, ev.currency)} <span className={`pill ${s.state}`}>{s.state}</span></p>
            {ev.payee && <p className="mut">Depositar a: {ev.payee}</p>}
            {mine.map((p) => (
              <div key={p.id} className="mut">
                {money(Number(p.amount), p.currency)} · <span className={`pill ${p.status}`}>{p.status}{p.verified_by === "auto" ? " (auto)" : ""}</span>
                {p.receipt_path && <> · <a href={`/comprobante/${p.id}`} target="_blank">ver</a></>}
                {p.status === "revision" && (
                  <form action={withdrawReceipt} style={{ display: "inline" }}><input type="hidden" name="payment_id" value={p.id} /> <button className="ghost">Retirar</button></form>
                )}
                {p.reasons?.map((r, i) => <div key={i} className="err">• {REASON_TEXT[r.k] ?? r.k}{r.a ? ` (${r.a})` : ""}</div>)}
              </div>
            ))}
            {s.balance > 0 && (
              <form action={uploadReceipt} className="row" style={{ marginTop: 10 }}>
                <input type="hidden" name="entry_id" value={en.id} />
                <div><label>Monto del comprobante</label><input name="amount" type="number" step="0.01" min="0.01" defaultValue={s.balance} required /></div>
                <div><label>Imagen (JPG/PNG/WebP, máx. 6 MB)</label><input name="file" type="file" accept="image/jpeg,image/png,image/webp" required /></div>
                <button>Subir y verificar</button>
              </form>
            )}
            <form action={unlinkEntry}><input type="hidden" name="entry_id" value={en.id} /><button className="ghost" style={{ marginTop: 8 }}>Desvincular</button></form>
          </div>
        );
      })}

      <h2>Vincular una inscripción</h2>
      <form action={linkEntry} className="card row">
        <div><label>Inscripción</label>
          <select name="entry_id" required>
            {open?.filter((o) => !ids.includes(o.id)).map((o) => (
              <option key={o.id} value={o.id}>{o.name} · {(o.categories as unknown as { name: string })?.name} · {(o.events as unknown as { name: string })?.name}</option>
            ))}
          </select></div>
        <button>Vincular</button>
      </form>
    </>
  );
}
