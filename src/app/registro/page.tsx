import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { SITE } from "@/lib/nav";

async function registro(fd: FormData) {
  "use server";
  const sb = await supabaseServer();
  const { error } = await sb.auth.signUp({
    email: String(fd.get("email")),
    password: String(fd.get("password")),
    options: { data: { name: String(fd.get("name")) }, emailRedirectTo: `${SITE}/auth/confirm` },
  });
  if (error) redirect("/registro?e=" + encodeURIComponent(error.message));
  redirect("/registro?ok=1");
}

export default async function Registro({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { e, ok } = await searchParams;
  if (ok) return <div className="card"><h1>Revisa tu correo</h1><p>Te enviamos un enlace para confirmar tu cuenta.</p></div>;
  return (
    <form action={registro} className="card" style={{ maxWidth: 380 }}>
      <h1>Crear cuenta</h1>
      {e && <p className="err">{e}</p>}
      <label>Nombre</label><input name="name" required />
      <label>Correo</label><input name="email" type="email" required />
      <label>Contraseña (mín. 8)</label><input name="password" type="password" minLength={8} required />
      <p><button>Crear cuenta</button></p>
      <p className="mut">¿Ya tienes cuenta? <Link href="/login">Entrar</Link></p>
    </form>
  );
}
