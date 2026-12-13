import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/guard";
import { KIND_LABEL, type Kind } from "@/lib/pay";
import { updateEvent, addCategory, deleteCategory, addEntry, deleteEntry } from "../actions";

export const dynamic = "force-dynamic";

export default async function EventAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireStaff(id);
  const { data: ev } = await sb.from("events").select("*").eq("id", id).maybeSingle();
  if (!ev) notFound();
  const { data: cats } = await sb.from("categories").select("*, entries(id,name,members)").eq("event_id", id).order("created_at");
  return (
    <>
      <h1>{ev.name}</h1>
      <p><Link href={`/organizador/${id}/pagos`} className="btn">Pagos</Link> <Link href={`/e/${ev.slug}`}>Página pública</Link></p>
      <form action={updateEvent} className="card row">
        <input type="hidden" name="id" value={id} />
        <div><label>Nombre</label><input name="name" defaultValue={ev.name} /></div>
        <div><label>Sede</label><input name="venue" defaultValue={ev.venue} /></div>
        <div><label>Fecha</label><input name="starts_on" type="date" defaultValue={ev.starts_on ?? ""} /></div>
        <button>Guardar</button>
      </form>
      <form action={addCategory} className="card row">
        <input type="hidden" name="event_id" value={id} />
        <div><label>Nueva categoría</label><input name="name" required /></div>
        <div><label>Tipo</label><select name="kind"><option value="solo">Solista</option><option value="pareja">Pareja</option><option value="grupo">Grupo</option></select></div>
        <button>Agregar</button>
      </form>
      {cats?.map((c) => (
        <div className="card" key={c.id}>
          <h2>{c.name} <span className="mut">· {KIND_LABEL[c.kind as Kind]}</span></h2>
          <table><tbody>
            {(c.entries as { id: string; name: string; members: number }[]).map((en) => (
              <tr key={en.id}><td>{en.name}</td><td>{en.members} pers.</td>
                <td><form action={deleteEntry}><input type="hidden" name="event_id" value={id} /><input type="hidden" name="entry_id" value={en.id} /><button className="ghost">Quitar</button></form></td></tr>
            ))}
          </tbody></table>
          <form action={addEntry} className="row" style={{ marginTop: 8 }}>
            <input type="hidden" name="event_id" value={id} /><input type="hidden" name="category_id" value={c.id} />
            <div><label>Inscrito</label><input name="name" required /></div>
            {c.kind === "grupo" && <div><label>Integrantes</label><input name="members" type="number" min="2" defaultValue="6" /></div>}
            <button>Inscribir</button>
          </form>
          <form action={deleteCategory}><input type="hidden" name="event_id" value={id} /><input type="hidden" name="category_id" value={c.id} /><button className="ghost" style={{ marginTop: 8 }}>Eliminar categoría</button></form>
        </div>
      ))}
    </>
  );
}
