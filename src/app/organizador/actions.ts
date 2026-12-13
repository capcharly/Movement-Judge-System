"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff, requireUser } from "@/lib/guard";
import { slugify } from "@/lib/pay";
import { verifyPayment } from "@/lib/verify";

const num = (v: FormDataEntryValue | null) => Number(v ?? 0) || 0;

export async function createEvent(fd: FormData) {
  const { sb, user } = await requireUser();
  const name = String(fd.get("name")).trim();
  if (!name) return;
  const slug = `${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await sb.from("events").insert({
    name, slug, venue: String(fd.get("venue") ?? ""), starts_on: String(fd.get("starts_on") || "") || null,
    currency: String(fd.get("currency") || "MXN"), owner_id: user.id,
  }).select("id").single();
  if (error || !data) return;
  redirect(`/organizador/${data.id}`);
}

export async function updateEvent(fd: FormData) {
  const id = String(fd.get("id")); const { sb } = await requireStaff(id);
  await sb.from("events").update({
    name: String(fd.get("name")), venue: String(fd.get("venue") ?? ""), starts_on: String(fd.get("starts_on") || "") || null,
  }).eq("id", id);
  revalidatePath(`/organizador/${id}`);
}

export async function addCategory(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  await sb.from("categories").insert({ event_id: id, name: String(fd.get("name")), kind: String(fd.get("kind")) });
  revalidatePath(`/organizador/${id}`);
}

export async function deleteCategory(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  await sb.from("categories").delete().eq("id", String(fd.get("category_id")));
  revalidatePath(`/organizador/${id}`);
}

export async function addEntry(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  await sb.from("entries").insert({
    event_id: id, category_id: String(fd.get("category_id")), name: String(fd.get("name")),
    members: Math.max(1, num(fd.get("members")) || 1),
  });
  revalidatePath(`/organizador/${id}`);
}

export async function deleteEntry(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  await sb.from("entries").delete().eq("id", String(fd.get("entry_id")));
  revalidatePath(`/organizador/${id}`);
}

export async function updateBilling(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  await sb.from("events").update({
    currency: String(fd.get("currency") || "MXN"),
    fee_mode: String(fd.get("fee_mode")) === "rutina" ? "rutina" : "persona",
    fees: { solo: num(fd.get("solo")), pareja: num(fd.get("pareja")), grupo: num(fd.get("grupo")) },
    payee: String(fd.get("payee") ?? ""), pay_gate: fd.get("pay_gate") === "on",
  }).eq("id", id);
  revalidatePath(`/organizador/${id}/pagos`);
}

export async function addManualPayment(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb, user } = await requireStaff(id);
  const { data: ev } = await sb.from("events").select("currency").eq("id", id).single();
  const amount = num(fd.get("amount"));
  if (!(amount > 0)) return;
  await sb.from("payments").insert({
    event_id: id, entry_id: String(fd.get("entry_id")), amount, currency: ev?.currency ?? "MXN",
    method: String(fd.get("method") || "efectivo"), paid_on: String(fd.get("paid_on") || "") || null,
    source: "manual", status: "verificado", verified_by: "admin", created_by: user.id,
  });
  revalidatePath(`/organizador/${id}/pagos`);
}

export async function setPaymentStatus(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  const status = String(fd.get("status"));
  if (!["verificado", "rechazado", "revision"].includes(status)) return;
  await sb.from("payments").update({ status, verified_by: status === "verificado" ? "admin" : null }).eq("id", String(fd.get("payment_id")));
  revalidatePath(`/organizador/${id}/pagos`);
}

export async function reverifyPayment(fd: FormData) {
  const id = String(fd.get("event_id")); await requireStaff(id);
  await verifyPayment(String(fd.get("payment_id")));
  revalidatePath(`/organizador/${id}/pagos`);
}

export async function deletePayment(fd: FormData) {
  const id = String(fd.get("event_id")); const { sb } = await requireStaff(id);
  await sb.from("payments").delete().eq("id", String(fd.get("payment_id")));
  revalidatePath(`/organizador/${id}/pagos`);
}
