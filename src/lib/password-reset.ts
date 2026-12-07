import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";

/**
 * Şifre sıfırlama jetonları.
 *
 * Auth.js'in zaten var olan VerificationToken tablosu kullanılıyor — şema
 * değişikliği yok. Tabloya jetonun kendisi değil SHA-256 özeti yazılıyor:
 * veritabanı sızsa bile içindeki jetonlarla şifre değiştirilemez.
 *
 * identifier = "sifre:<e-posta>"
 */

const TTL_MINUTES = 60;
/** Aynı adrese bu süre dolmadan ikinci bağlantı gönderilmez */
const RESEND_COOLDOWN_MINUTES = 5;

const identifierFor = (email: string) => `sifre:${email.toLowerCase()}`;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Yeni jeton üretir. Son birkaç dakika içinde zaten üretildiyse null döner
 * (bağlantı kutusunu doldurup e-posta bombardımanına çevirmeyi engeller).
 */
export async function createPasswordResetToken(email: string): Promise<string | null> {
  const identifier = identifierFor(email);
  const now = Date.now();

  const recent = await prisma.verificationToken.findFirst({
    where: {
      identifier,
      // Son birkaç dakikada üretilmiş normal jeton; 7 günlük davet jetonu
      // "şifremi unuttum"u engellemesin diye üst sınır da var
      expires: {
        gt: new Date(now + (TTL_MINUTES - RESEND_COOLDOWN_MINUTES) * 60_000),
        lte: new Date(now + TTL_MINUTES * 60_000),
      },
    },
    select: { token: true },
  });
  if (recent) return null;

  return issueToken(identifier, TTL_MINUTES);
}

/** Davet bağlantısının geçerlilik süresi — yönetici hesap açınca */
export const INVITE_TTL_DAYS = 7;

/**
 * Yönetici tarafından açılan hesaba "şifreni belirle" bağlantısı. Aynı jeton
 * tablosu ve /sifre-yenile sayfası kullanılır; yalnızca süre uzun ve bekleme
 * süresi yok (yönetici bilinçli olarak gönderiyor).
 */
export async function createInviteToken(email: string): Promise<string> {
  return issueToken(identifierFor(email), INVITE_TTL_DAYS * 24 * 60);
}

async function issueToken(identifier: string, ttlMinutes: number): Promise<string> {
  const now = Date.now();
  const token = randomBytes(32).toString("base64url");

  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: {
        identifier,
        token: digest(token),
        expires: new Date(now + ttlMinutes * 60_000),
      },
    }),
  ]);

  return token;
}

/** Jeton geçerliyse e-posta adresini döndürür; değilse null */
export async function checkPasswordResetToken(email: string, token: string) {
  const row = await prisma.verificationToken.findUnique({
    where: { token: digest(token) },
    select: { identifier: true, expires: true },
  });
  if (!row || row.identifier !== identifierFor(email)) return null;
  if (row.expires.getTime() < Date.now()) return null;
  return email.toLowerCase();
}

/** Şifre değiştikten sonra o adrese ait tüm jetonları geçersiz kılar */
export async function consumePasswordResetTokens(email: string) {
  await prisma.verificationToken.deleteMany({ where: { identifier: identifierFor(email) } });
}

export const PASSWORD_RESET_TTL_MINUTES = TTL_MINUTES;
