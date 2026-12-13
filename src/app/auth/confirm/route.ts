import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const hash = q.get("token_hash");
  const type = q.get("type") as EmailOtpType | null;
  if (hash && type) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.verifyOtp({ type, token_hash: hash });
    if (!error) return NextResponse.redirect(new URL("/perfil", req.url));
  }
  return NextResponse.redirect(new URL("/login?e=" + encodeURIComponent("Enlace inválido o vencido"), req.url));
}
