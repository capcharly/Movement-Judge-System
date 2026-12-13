import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Movement Judgment System", description: "Plataforma de jueceo para eventos de baile" };

export default async function Root({ children }: { children: ReactNode }) {
  let email: string | null = null;
  try {
    const sb = await supabaseServer();
    email = (await sb.auth.getUser()).data.user?.email ?? null;
  } catch { /* sin configurar */ }
  return (
    <html lang="es">
      <body>
        <nav>
          <b><Link href="/">Movement Judgment System</Link></b>
          {email ? (<>
            <Link href="/perfil">Mi perfil</Link>
            <Link href="/organizador">Organizador</Link>
            <form action="/auth/salir" method="post"><button className="ghost">Salir</button></form>
          </>) : (<>
            <Link href="/login">Entrar</Link>
            <Link href="/registro" className="btn">Crear cuenta</Link>
          </>)}
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
