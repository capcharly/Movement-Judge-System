import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

async function login(fd: FormData) {
  "use server";
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email: String(fd.get("email")), password: String(fd.get("password")) });
  if (error) redirect("/login?e=" + encodeURIComponent("Correo o contraseña incorrectos"));
  redirect("/perfil");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <form action={login} className="card" style={{ maxWidth: 380 }}>
      <h1>Entrar</h1>
      {e && <p className="err">{e}</p>}
      <label>Correo</label><input name="email" type="email" required />
      <label>Contraseña</label><input name="password" type="password" required />
      <p><button>Entrar</button></p>
      <p className="mut">¿No tienes cuenta? <Link href="/registro">Crear cuenta</Link></p>
    </form>
  );
}
