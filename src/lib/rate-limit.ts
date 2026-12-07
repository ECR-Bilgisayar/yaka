import { createHash } from "node:crypto";
import { headers } from "next/headers";

import { prisma } from "@/lib/prisma";

/**
 * İstek sınırlama — sabit pencereli sayaç, PostgreSQL'de.
 *
 * Vercel gibi sunucusuz ortamlarda istekler farklı örneklere düşer; bellekte
 * tutulan sayaç her örnekte ayrı sayardı. Tek bir SQL ifadesiyle (UPSERT)
 * sayılır, yarış durumu yok.
 *
 * IP ve e-posta açık saklanmaz: anahtar, AUTH_SECRET ile tuzlanmış özettir.
 * Veritabanı hatasında istek ENGELLENMEZ (loglanır) — sınırlayıcı arızası
 * müşteriyi siteden kilitlemesin.
 */

export type RateRule = { limit: number; windowSeconds: number };

/** Tüm sınırlar tek yerde — ihtiyaç olursa buradan ayarlanır */
export const RATE_RULES = {
  /** Giriş denemesi — aynı IP'den */
  loginIp: { limit: 20, windowSeconds: 15 * 60 },
  /** Giriş denemesi — aynı e-postaya (dağıtık şifre denemesine karşı) */
  loginEmail: { limit: 8, windowSeconds: 15 * 60 },
  register: { limit: 5, windowSeconds: 60 * 60 },
  forgotPassword: { limit: 5, windowSeconds: 15 * 60 },
  resetPassword: { limit: 10, windowSeconds: 15 * 60 },
  quote: { limit: 5, windowSeconds: 60 * 60 },
  /** Hesap bilgilerinden şifre değiştirme — kullanıcı başına */
  changePassword: { limit: 10, windowSeconds: 15 * 60 },
  /** Verilerimi indir / hesabımı kapat — kullanıcı başına */
  accountData: { limit: 10, windowSeconds: 60 * 60 },
  /** Kartla ödeme başlatma — kullanıcı başına */
  cardPayment: { limit: 10, windowSeconds: 15 * 60 },
  /** Dosya yükleme — kullanıcı başına */
  upload: { limit: 60, windowSeconds: 60 * 60 },
} satisfies Record<string, RateRule>;

export type RateBucket = keyof typeof RATE_RULES;

export type RateResult = { ok: true } | { ok: false; retryAfterSeconds: number };

function digest(value: string) {
  return createHash("sha256")
    .update(`${process.env.AUTH_SECRET ?? "yaka-ipi"}|${value.trim().toLowerCase()}`)
    .digest("base64url")
    .slice(0, 32);
}

/** Bir isteği sayar; sınır aşıldıysa kaç saniye sonra tekrar denenebileceğini döner */
export async function hit(bucket: RateBucket, identifier: string): Promise<RateResult> {
  const rule = RATE_RULES[bucket];
  const key = `${bucket}:${digest(identifier)}`;

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; windowStart: Date }>>`
      INSERT INTO "RateLimit" ("key", "windowStart", "count")
      VALUES (${key}, NOW(), 1)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimit"."windowStart" < NOW() - make_interval(secs => ${rule.windowSeconds})
          THEN 1 ELSE "RateLimit"."count" + 1 END,
        "windowStart" = CASE
          WHEN "RateLimit"."windowStart" < NOW() - make_interval(secs => ${rule.windowSeconds})
          THEN NOW() ELSE "RateLimit"."windowStart" END
      RETURNING "count", "windowStart"`;

    const row = rows[0];
    if (!row || row.count <= rule.limit) return { ok: true };

    const elapsed = (Date.now() - new Date(row.windowStart).getTime()) / 1000;
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(rule.windowSeconds - elapsed)) };
  } catch (error) {
    console.error(`[rate-limit] sayılamadı (${bucket}), istek geçirildi`, error);
    return { ok: true };
  }
}

/** Birden fazla sayaçtan biri dolduysa reddeder (ör. IP + e-posta) */
export async function hitAll(checks: Array<[RateBucket, string]>): Promise<RateResult> {
  const results = await Promise.all(checks.map(([bucket, id]) => hit(bucket, id)));
  const blocked = results.filter((result) => !result.ok) as Array<{ retryAfterSeconds: number }>;
  if (blocked.length === 0) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.max(...blocked.map((b) => b.retryAfterSeconds)) };
}

/** İstemcinin IP'si — Vercel ve çoğu ters vekil x-forwarded-for'un başına yazar */
export function ipFrom(source: Headers): string {
  const forwarded = source.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || source.get("x-real-ip") || "bilinmiyor";
}

/** Server action ve sayfalarda istemci IP'si */
export async function clientIp(): Promise<string> {
  return ipFrom(await headers());
}

export function tooManyMessage(retryAfterSeconds: number) {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `Çok fazla deneme yapıldı. Lütfen ${minutes} dakika sonra tekrar deneyin.`;
}

/** Günlük görev: süresi çoktan geçmiş sayaçları siler */
export async function purgeRateLimits(olderThanHours = 24) {
  const result = await prisma.rateLimit.deleteMany({
    where: { windowStart: { lt: new Date(Date.now() - olderThanHours * 3_600_000) } },
  });
  return result.count;
}
