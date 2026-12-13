import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const sb = await supabaseServer();
  const { data: events } = await sb.from("events").select("slug,name,venue,starts_on").order("starts_on", { ascending: false });
  return (
    <>
      <h1>Eventos</h1>
      {!events?.length && <p className="mut">Aún no hay eventos publicados.</p>}
      {events?.map((e) => (
        <Link key={e.slug} href={`/e/${e.slug}`}>
          <div className="card"><h2>{e.name}</h2><span className="mut">{e.venue} · {e.starts_on ?? "fecha por definir"}</span></div>
        </Link>
      ))}
    </>
  );
}
