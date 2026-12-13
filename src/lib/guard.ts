import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export async function requireUser() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login");
  return { sb, user: data.user };
}

export async function requireStaff(eventId: string) {
  const { sb, user } = await requireUser();
  const { data } = await sb.rpc("is_staff", { eid: eventId });
  if (!data) redirect("/organizador");
  return { sb, user };
}
