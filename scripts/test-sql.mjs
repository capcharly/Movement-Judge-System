// Prueba de RLS con PGlite (Postgres en memoria). Simula auth.uid() y el esquema storage mínimo.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
  create table storage.buckets(id text primary key, name text, public boolean);
  create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n,'/') $$;
  create publication supabase_realtime;
`);
let sql = readFileSync("supabase/migrations/0001_init.sql", "utf8").replace(/create extension[^;]*;/, "");
await db.exec(sql);
await db.exec(`grant usage on schema public, storage to authenticated; grant all on all tables in schema public to authenticated; grant all on all tables in schema storage to authenticated;`);

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", C = "00000000-0000-0000-0000-00000000000c";
for (const u of [A, B, C]) await db.exec(`insert into auth.users values ('${u}','{"name":"u"}')`);
const as = async (uid, q, params) => {
  await db.exec(`set role authenticated; select set_config('app.uid','${uid}',false)`);
  try { return await db.query(q, params); } finally { await db.exec(`reset role`); }
};
const fails = async (uid, q, params) => { try { await as(uid, q, params); return false; } catch { return true; } };

// A organiza
const ev = (await as(A, `insert into events(slug,name,owner_id) values('t','T','${A}') returning id`)).rows[0].id;
const cat = (await as(A, `insert into categories(event_id,name,kind) values('${ev}','Solo','solo') returning id`)).rows[0].id;
const en = (await as(A, `insert into entries(event_id,category_id,name) values('${ev}','${cat}','Ana') returning id`)).rows[0].id;
// C (no staff) no puede escribir
assert.ok(await fails(C, `insert into categories(event_id,name) values('${ev}','x')`), "no-staff no crea categorías");
// B se vincula a su inscripción y sube comprobante en revisión
await as(B, `insert into entry_members values('${en}','${B}')`);
assert.ok(await fails(C, `insert into entry_members values('${en}','${B}')`), "no se puede vincular a otro");
await as(B, `insert into payments(event_id,entry_id,amount,source,status,created_by) values('${ev}','${en}',100,'perfil','revision','${B}')`);
// B no puede auto-verificarse
assert.ok(await fails(B, `insert into payments(event_id,entry_id,amount,source,status,verified_by,created_by) values('${ev}','${en}',100,'perfil','verificado','auto','${B}')`), "no auto-verificar");
assert.ok(await fails(B, `insert into payments(event_id,entry_id,amount,source,status,created_by) values('${ev}','${en}',100,'manual','revision','${B}')`), "no origen manual");
assert.equal((await as(B, `update payments set status='verificado' where entry_id='${en}' returning id`)).rows.length, 0, "no actualiza pagos");
// C (no vinculado) no ve pagos; A (staff) sí
assert.equal((await as(C, `select * from payments`)).rows.length, 0);
assert.equal((await as(A, `select * from payments`)).rows.length, 1);
// C no se cuela como competidor de otra inscripción con pago
assert.ok(await fails(C, `insert into payments(event_id,entry_id,amount,source,status,created_by) values('${ev}','${en}',50,'perfil','revision','${C}')`), "no vinculado no paga");
// B ve pagos que el organizador registró en su inscripción
await as(A, `insert into payments(event_id,entry_id,amount,source,status,verified_by,created_by) values('${ev}','${en}',200,'manual','verificado','admin','${A}')`);
assert.equal((await as(B, `select * from payments`)).rows.length, 2);
// perfiles: B no lee el de C
assert.equal((await as(B, `select * from profiles where id='${C}'`)).rows.length, 0);
assert.equal((await as(A, `select * from profiles where id='${B}'`)).rows.length, 1, "staff ve competidores de su evento");
// storage: solo la carpeta propia
assert.ok(await fails(B, `insert into storage.objects(bucket_id,name) values('receipts','${ev}/${C}/x.jpg')`), "storage ajeno");
await as(B, `insert into storage.objects(bucket_id,name) values('receipts','${ev}/${B}/x.jpg')`);
assert.equal((await as(A, `select * from storage.objects`)).rows.length, 1, "staff lee comprobantes de su evento");
assert.equal((await as(C, `select * from storage.objects`)).rows.length, 0);
console.log("RLS OK");
