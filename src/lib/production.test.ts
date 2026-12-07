import { test } from "node:test";
import assert from "node:assert/strict";

import { addBusinessDays, hasExpress, promisedShipDate } from "./production";

const tr = (date: Date) =>
  date.toLocaleString("tr-TR", {
    timeZone: "Europe/Istanbul",
    dateStyle: "short",
    timeStyle: "short",
  });

test("iş günü: hafta sonu atlanır, Türkiye saatiyle günün sonu", () => {
  // Pazartesi 7 Aralık 2026, 10:00 TR + 5 iş günü → Pazartesi 14 Aralık 23:59
  assert.equal(tr(addBusinessDays(new Date("2026-12-07T07:00:00Z"), 5)), "14.12.2026 23:59");
  // Cuma + 1 iş günü → Pazartesi
  assert.equal(tr(addBusinessDays(new Date("2026-12-11T07:00:00Z"), 1)), "14.12.2026 23:59");
  // Cumartesi başlangıç + 5 → Cuma
  assert.equal(tr(addBusinessDays(new Date("2026-12-12T07:00:00Z"), 5)), "18.12.2026 23:59");
  // TR saatiyle Salı 00:30 (UTC Pazartesi 21:30) Salı'dan sayılır
  assert.equal(tr(addBusinessDays(new Date("2026-12-07T21:30:00Z"), 1)), "9.12.2026 23:59");
});

test("ekspres seçimi ve ayar eksikse tarih yok", () => {
  const items = [
    { selectedOptions: [{ optionCode: "width", valueCode: "20mm" }] },
    { selectedOptions: [{ optionCode: "production_speed", valueCode: "express" }] },
  ];
  assert.equal(hasExpress(items), true);
  assert.equal(hasExpress([{ selectedOptions: [] }, { selectedOptions: null }]), false);

  const monday = new Date("2026-12-07T07:00:00Z");
  assert.equal(
    tr(promisedShipDate(monday, { productionDays: 5, expressDays: 2 }, true)!),
    "9.12.2026 23:59",
  );
  // Ekspres süresi girilmemişse standart süre
  assert.equal(
    tr(promisedShipDate(monday, { productionDays: 5, expressDays: null }, true)!),
    "14.12.2026 23:59",
  );
  assert.equal(promisedShipDate(monday, { productionDays: null, expressDays: null }, false), null);
});
