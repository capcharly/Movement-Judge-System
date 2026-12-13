import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, money, type Fees, type Kind } from "@/lib/pay";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data: ev } = await sb.from("events").select("*").eq("slug", slug).maybeSingle();
  if (!ev) notFound();
  const { data: cats } = await sb.from("categories").select("*, entries(id,name,run_order)").eq("event_id", ev.id).order("created_at");
  const fees = ev.fees as Fees;
  return (
    <>
      <h1>{ev.name}</h1>
      <p className="mut">{ev.venue} · {ev.starts_on ?? "fecha por definir"}</p>
      <div className="card"><h2>Cuotas ({ev.fee_mode === "persona" ? "por persona" : "por rutina"})</h2>
        {(Object.keys(fees) as Kind[]).map((k) => <div key={k}>{KIND_LABEL[k]}: {money(Number(fees[k]), ev.currency)}</div>)}
      </div>
      {cats?.map((c) => (
        <div className="card" key={c.id}><h2>{c.name} <span className="mut">· {KIND_LABEL[c.kind as Kind]}</span></h2>
          {(c.entries as { id: string; name: string }[]).map((en) => <div key={en.id}>{en.name}</div>)}
          {!(c.entries as unknown[]).length && <span className="mut">Sin inscritos</span>}
        </div>
      ))}
    </>
  );
}
