"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guard";
import { verifyPayment } from "@/lib/verify";

export async function saveProfile(fd: FormData) {
  const { sb, user } = await requireUser();
  await sb.from("profiles").update({
    name: String(fd.get("name") ?? ""), phone: String(fd.get("phone") ?? ""), city: String(fd.get("city") ?? ""),
  }).eq("id", user.id);
  revalidatePath("/perfil");
}

export async function linkEntry(fd: FormData) {
  const { sb, user } = await requireUser();
  await sb.from("entry_members").insert({ entry_id: String(fd.get("entry_id")), user_id: user.id });
  revalidatePath("/perfil");
}

export async function unlinkEntry(fd: FormData) {
  const { sb, user } = await requireUser();
  await sb.from("entry_members").delete().eq("entry_id", String(fd.get("entry_id"))).eq("user_id", user.id);
  revalidatePath("/perfil");
}

const OK_MIME = ["image/jpeg", "image/png", "image/webp"];

export async function uploadReceipt(fd: FormData) {
  const { sb, user } = await requireUser();
  const entryId = String(fd.get("entry_id"));
  const amount = Number(fd.get("amount"));
  const file = fd.get("file") as File | null;
  if (!file || !file.size || !OK_MIME.includes(file.type) || file.size > 6_000_000 || !(amount > 0)) return;

  const { data: en } = await sb.from("entries").select("id,event_id").eq("id", entryId).single();
  if (!en) return;
  const { data: ev } = await sb.from("events").select("currency").eq("id", en.event_id).single();

  const id = crypto.randomUUID();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${en.event_id}/${user.id}/${id}.${ext}`;
  const up = await sb.storage.from("receipts").upload(path, file, { contentType: file.type });
  if (up.error) return;

  // RLS: solo puede crear source='perfil', status='revision', sin verificación.
  const ins = await sb.from("payments").insert({
    id, event_id: en.event_id, entry_id: entryId, amount, currency: ev?.currency ?? "MXN",
    method: "transferencia", source: "perfil", status: "revision", receipt_path: path, created_by: user.id,
  });
  if (ins.error) { await sb.storage.from("receipts").remove([path]); return; }

  await verifyPayment(id); // servidor, service role
  revalidatePath("/perfil");
}

export async function withdrawReceipt(fd: FormData) {
  const { sb } = await requireUser();
  const id = String(fd.get("payment_id"));
  const { data: p } = await sb.from("payments").select("receipt_path").eq("id", id).maybeSingle();
  const del = await sb.from("payments").delete().eq("id", id); // RLS: solo propios en revisión
  if (!del.error && p?.receipt_path) await sb.storage.from("receipts").remove([p.receipt_path]);
  revalidatePath("/perfil");
}
