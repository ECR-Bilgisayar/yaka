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
      expires: { gt: new Date(now + (TTL_MINUTES - RESEND_COOLDOWN_MINUTES) * 60_000) },
    },
    select: { token: true },
  });
  if (recent) return null;

  const token = randomBytes(32).toString("base64url");

  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: {
        identifier,
        token: digest(token),
        expires: new Date(now + TTL_MINUTES * 60_000),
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
