import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Redirige a una URL firmada de 60 s. RLS decide si el usuario puede ver el pago. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const sb = await supabaseServer();
  const { data: p } = await sb.from("payments").select("receipt_path").eq("id", id).maybeSingle();
  if (!p?.receipt_path) return new NextResponse("No encontrado", { status: 404 });
  const { data } = await sb.storage.from("receipts").createSignedUrl(p.receipt_path, 60);
  if (!data) return new NextResponse("Sin acceso", { status: 403 });
  return NextResponse.redirect(data.signedUrl);
}
