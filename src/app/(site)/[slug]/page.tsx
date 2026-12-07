import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { prisma } from "@/lib/prisma";

/** Panelden yönetilen yasal ve bilgilendirme sayfaları */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await prisma.sitePage.findUnique({
    where: { slug },
    select: { title: true, isActive: true },
  });

  if (!page?.isActive) return { title: "Sayfa bulunamadı", robots: { index: false } };
  return { title: page.title, alternates: { canonical: `/${slug}` } };
}

export default async function SiteContentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const page = await prisma.sitePage.findUnique({ where: { slug } });
  if (!page || !page.isActive || page.content.trim().length === 0) notFound();

  // İçerik düz metin olarak giriliyor; boş satır paragraf ayırıcı
  const paragraphs = page.content
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <div className="shell max-w-3xl py-12">
      <Link href="/" className="text-ink-muted text-sm hover:underline">
        ← Ana sayfa
      </Link>

      <h1 className="mt-4 text-3xl font-bold">{page.title}</h1>
      <p className="text-ink-muted spec mt-2 text-sm">
        Son güncelleme: {page.updatedAt.toLocaleDateString("tr-TR")}
      </p>

      <div className="mt-8 space-y-4">
        {paragraphs.map((paragraph, index) => (
          <p key={index} className="text-ink-soft leading-relaxed whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>
    </div>
  );
}
