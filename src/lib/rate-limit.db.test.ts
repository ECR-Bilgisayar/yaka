import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * Sayaç SQL'inin gerçek PostgreSQL'e karşı testi. DATABASE_URL gerçek bir
 * veritabanını göstermiyorsa atlanır (`pnpm test` veritabanısız da çalışsın).
 * Çalıştırmak için: DATABASE_URL=postgresql://… pnpm test
 */
const hasDb = /^postgres(ql)?:\/\/.+\/.+/.test(process.env.DATABASE_URL ?? "");

test(
  "istek sınırı: sınıra kadar geçer, sonra durur; pencere dolunca sıfırlanır",
  { skip: !hasDb && "DATABASE_URL yok" },
  async () => {
    const { hit, RATE_RULES } = await import("./rate-limit");
    const { prisma } = await import("./prisma");
    const identifier = `test-${randomUUID()}`;
    const { limit } = RATE_RULES.quote;

    for (let i = 1; i <= limit; i++)
      assert.deepEqual(
        await hit("quote", identifier),
        { ok: true },
        `${i}. istek`,
      );
    const blocked = await hit("quote", identifier);
    assert.equal(blocked.ok, false);
    assert.ok(
      !blocked.ok &&
        blocked.retryAfterSeconds > 0 &&
        blocked.retryAfterSeconds <= RATE_RULES.quote.windowSeconds,
    );

    // Kişisel veri açık saklanmaz
    const rows = await prisma.rateLimit.findMany({
      where: { key: { startsWith: "quote:" } },
    });
    assert.ok(rows.every((row) => !row.key.includes(identifier)));

    // Pencereyi geçmişe çek: sayaç sıfırlanmalı
    await prisma.$executeRaw`UPDATE "RateLimit" SET "windowStart" = NOW() - INTERVAL '2 hours' WHERE "count" > ${limit}`;
    assert.deepEqual(await hit("quote", identifier), { ok: true });

    // Eşzamanlı istekler kaybolmaz (tek UPSERT)
    const parallelId = `test-${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: limit + 3 }, () => hit("quote", parallelId)),
    );
    assert.equal(results.filter((result) => result.ok).length, limit);

    await prisma.$disconnect();
  },
);
