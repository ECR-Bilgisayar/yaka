import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CUSTOMER_TIMELINE,
  NEXT_STATUSES,
  ORDER_STATUS_META,
} from "./order-status";
import { DEDICATED_TARGETS, PROOF_SENDABLE, SHIPPABLE } from "./order-workflow";

const statuses = Object.keys(ORDER_STATUS_META) as Array<
  keyof typeof NEXT_STATUSES
>;

test("her durumun etiketi ve geçiş listesi var", () => {
  for (const status of statuses) {
    assert.ok(ORDER_STATUS_META[status].label, status);
    assert.ok(Array.isArray(NEXT_STATUSES[status]), status);
  }
});

test("hiçbir durum kendine geçmez; teslim ve iptal son durumdur", () => {
  for (const status of statuses)
    assert.ok(!NEXT_STATUSES[status].includes(status), status);
  assert.deepEqual(NEXT_STATUSES.DELIVERED, []);
  assert.deepEqual(NEXT_STATUSES.CANCELLED, []);
});

test("müşteri zaman çizelgesi ödeme beklemeden teslime kesintisiz ilerleyebilir", () => {
  // Çizelgedeki her adımdan bir sonrakine (ara adımlarla) ulaşılabilmeli
  const reachable = (
    from: string,
    to: string,
    seen = new Set<string>(),
  ): boolean => {
    if (from === to) return true;
    seen.add(from);
    return NEXT_STATUSES[from as keyof typeof NEXT_STATUSES].some(
      (next) => !seen.has(next) && reachable(next, to, seen),
    );
  };
  for (let i = 0; i < CUSTOMER_TIMELINE.length - 1; i++) {
    assert.ok(
      reachable(CUSTOMER_TIMELINE[i], CUSTOMER_TIMELINE[i + 1]),
      `${CUSTOMER_TIMELINE[i]} → ${CUSTOMER_TIMELINE[i + 1]}`,
    );
  }
});

test("üretime giren sipariş iptal edilemez, kargodaki siparişte geri dönüş yok", () => {
  assert.ok(!NEXT_STATUSES.IN_PRODUCTION.includes("CANCELLED"));
  assert.deepEqual(NEXT_STATUSES.SHIPPED, ["DELIVERED"]);
});

test("kendi ekranı olan geçişler elle menüde gösterilmeyecek şekilde tanımlı", () => {
  assert.deepEqual([...DEDICATED_TARGETS].sort(), ["PROOF_SENT", "SHIPPED"]);
  // Onay görseli üretimden önce, kargo onaydan sonra
  assert.ok(!PROOF_SENDABLE.includes("IN_PRODUCTION"));
  assert.ok(!SHIPPABLE.includes("AWAITING_PAYMENT"));
});
