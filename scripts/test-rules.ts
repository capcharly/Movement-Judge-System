import assert from "node:assert/strict";
import { judgeReceipt, type ReceiptRead } from "../src/lib/rules.ts";
import { dueFor, payState, membersOf } from "../src/lib/pay.ts";

const fees = { solo: 400, pareja: 350, grupo: 250 };
// por persona
assert.equal(dueFor("solo", 1, fees, "persona", 0), 400);
assert.equal(dueFor("pareja", 2, fees, "persona", 0), 700);
assert.equal(dueFor("grupo", 6, fees, "persona", 0), 1500);
assert.equal(dueFor("grupo", 6, fees, "rutina", 100), 150);
assert.equal(membersOf("pareja", 9), 2);

// saldos
const p = (amount: number, status: "revision" | "verificado" | "rechazado") => ({ id: "x", entry_id: "e", amount, currency: "MXN", status });
assert.equal(payState(700, [p(700, "verificado")]).state, "pagado");
assert.equal(payState(700, [p(300, "verificado")]).state, "parcial");
assert.equal(payState(700, [p(300, "revision")]).state, "revision");
assert.equal(payState(700, []).state, "pendiente");
assert.equal(payState(700, [p(300, "verificado")]).balance, 400);

// reglas del comprobante
const good: ReceiptRead = { legible: true, amount: 700, currency: "MXN", date: "2026-12-01", payee: "Academia Movimiento SA", reference: "R1", edited: false };
const decl = { amount: 700, balance: 700, currency: "MXN", payee: "Academia Movimiento" };
const o = { today: "2026-12-12", knownReferences: [] as string[] };
assert.equal(judgeReceipt(good, decl, o).ok, true);
const keys = (r: ReceiptRead, d = decl, op = o) => judgeReceipt(r, d, op).reasons.map((x) => x.k);
assert.deepEqual(keys({ ...good, amount: 650 }), ["monto_distinto"]);
assert.deepEqual(keys(good, { ...decl, amount: 800, balance: 700 }), ["monto_distinto", "excede_saldo"]);
assert.deepEqual(keys({ ...good, currency: "USD" }), ["moneda_distinta"]);
assert.deepEqual(keys({ ...good, date: "2027-01-01" }), ["fecha_futura"]);
assert.deepEqual(keys({ ...good, date: "2026-03-01" }), ["fecha_antigua"]);
assert.deepEqual(keys({ ...good, payee: "Otra Persona" }), ["beneficiario_distinto"]);
assert.deepEqual(keys({ ...good, edited: true }), ["editado"]);
assert.deepEqual(keys(good, decl, { ...o, knownReferences: ["r1"] }), ["referencia_duplicada"]);
assert.ok(keys({ ...good, legible: false }).includes("ilegible"));
console.log("reglas y saldos OK");
