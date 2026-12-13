import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { createEvent } from "./actions";

export const dynamic = "force-dynamic";

export default async function Organizador() {
  const { sb, user } = await requireUser();
  const { data: mine } = await sb.from("events").select("id,name,starts_on").eq("owner_id", user.id).order("created_at", { ascending: false });
  return (
    <>
      <h1>Organizador</h1>
      <form action={createEvent} className="card">
        <h2>Nuevo evento</h2>
        <div className="row">
          <div><label>Nombre</label><input name="name" required /></div>
          <div><label>Sede</label><input name="venue" /></div>
          <div><label>Fecha</label><input name="starts_on" type="date" /></div>
          <div><label>Moneda</label><select name="currency"><option>MXN</option><option>USD</option><option>EUR</option></select></div>
          <button>Crear</button>
        </div>
      </form>
      {mine?.map((e) => (
        <Link key={e.id} href={`/organizador/${e.id}`}><div className="card"><h2>{e.name}</h2><span className="mut">{e.starts_on ?? "sin fecha"}</span></div></Link>
      ))}
    </>
  );
}
