import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { loadSettings, readText } from "@/lib/settings";
import { OPERATOR_NAME } from "@/lib/site";
import { termsHash, type Seller } from "@/lib/terms-hash";

export type { Seller } from "@/lib/terms-hash";

/**
 * Mesafeli satış sözleşmesi.
 *
 * Onay siparişe tarih ve sürümle yazılır. Sürüm, sözleşme sayfasının o anki
 * son güncellenme zamanıdır. Ayrıca metnin ve satıcı bilgilerinin o anki hali
 * TermsSnapshot olarak arşivlenir ve sipariş ona bağlanır: panelden metin
 * sonradan değişse de müşterinin onayladığı metin aynen gösterilebilir ve
 * müşteriye gönderilebilir (bkz. contract.ts).
 */

export const TERMS_SLUG = "mesafeli-satis-sozlesmesi";

export async function currentTerms(): Promise<{ href: string | null; version: string }> {
  const page = await prisma.sitePage.findUnique({
    where: { slug: TERMS_SLUG },
    select: { isActive: true, content: true, updatedAt: true },
  });
  const published = Boolean(page?.isActive && page.content.trim());
  return {
    href: published ? `/${TERMS_SLUG}` : null,
    // Metin yayınlanmamışsa bu da kayda geçsin
    version: published ? page!.updatedAt.toISOString() : "yayinlanmamis",
  };
}

export async function currentSeller(): Promise<Seller> {
  const settings = await loadSettings([
    "company_legal_name",
    "company_tax_office",
    "company_tax_number",
    "company_address",
    "contact_email",
    "contact_phone",
  ]);
  return {
    name: readText(settings, "company_legal_name") ?? OPERATOR_NAME,
    taxOffice: readText(settings, "company_tax_office"),
    taxNumber: readText(settings, "company_tax_number"),
    address: readText(settings, "company_address"),
    email: readText(settings, "contact_email"),
    phone: readText(settings, "contact_phone"),
  };
}

export type AcceptedTerms = {
  termsAcceptedAt: Date;
  termsVersion: string;
  termsSnapshotId: string | null;
};

/**
 * Onay anında siparişe yazılacak alanlar. Metin yayınlanmamışsa arşiv
 * kopyası oluşmaz (sürüm "yayinlanmamis" olarak kayda geçer).
 * Sipariş yazan işlemin içinden çağrılır.
 */
export async function acceptTerms(tx: Prisma.TransactionClient): Promise<AcceptedTerms> {
  const [page, seller] = await Promise.all([
    tx.sitePage.findUnique({
      where: { slug: TERMS_SLUG },
      select: { title: true, isActive: true, content: true, updatedAt: true },
    }),
    currentSeller(),
  ]);
  const now = new Date();
  if (!page?.isActive || !page.content.trim()) {
    return { termsAcceptedAt: now, termsVersion: "yayinlanmamis", termsSnapshotId: null };
  }

  const data = { title: page.title, content: page.content, seller };
  const hash = termsHash(data);
  const snapshot = await tx.termsSnapshot.upsert({
    where: { hash },
    create: { hash, ...data },
    update: {},
    select: { id: true },
  });
  return {
    termsAcceptedAt: now,
    termsVersion: page.updatedAt.toISOString(),
    termsSnapshotId: snapshot.id,
  };
}
