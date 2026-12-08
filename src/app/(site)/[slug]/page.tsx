import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { prisma } from "@/lib/prisma";
import { parseBody } from "@/lib/landing";
import { blocksIn, fillPageVariables, isPageBlock } from "@/lib/page-blocks";
import { readNumber, readText, taxRate } from "@/lib/settings";
import { RichText } from "@/components/rich-text";
import { PageBlock, loadPageBlockData, loadPageSettings } from "@/components/page-blocks";
import { OPERATOR_NAME, SITE_NAME, jsonLd } from "@/lib/site";
import { LandingView } from "./_components/landing-view";

/**
 * Kök adresteki panelden yönetilen sayfalar:
 *   1. açılış sayfaları (LandingPage) — "yaka-ipi-fiyatlari" gibi
 *   2. yasal ve bilgilendirme sayfaları (SitePage)
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  const landing = await prisma.landingPage.findUnique({
    where: { slug },
    select: { title: true, description: true, isActive: true },
  });
  if (landing?.isActive) {
    return {
      // Başlık kendi başına tam; şablondaki "· Logolu Yaka İpi" eki eklenmesin
      title: { absolute: landing.title },
      description: landing.description,
      alternates: { canonical: `/${slug}` },
      openGraph: {
        type: "website",
        url: `/${slug}`,
        title: landing.title,
        description: landing.description,
        siteName: SITE_NAME,
      },
    };
  }

  const page = await prisma.sitePage.findUnique({
    where: { slug },
    select: { title: true, isActive: true, description: true },
  });

  if (!page?.isActive) return { title: "Sayfa bulunamadı", robots: { index: false } };
  return {
    title: page.title,
    ...(page.description ? { description: page.description } : {}),
    alternates: { canonical: `/${slug}` },
    openGraph: {
      type: "website",
      url: `/${slug}`,
      title: page.title,
      ...(page.description ? { description: page.description } : {}),
      siteName: SITE_NAME,
    },
  };
}

export default async function SiteContentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const landing = await prisma.landingPage.findUnique({ where: { slug } });
  if (landing?.isActive) return <LandingView page={landing} />;

  const page = await prisma.sitePage.findUnique({ where: { slug } });
  if (!page || !page.isActive || page.content.trim().length === 0) notFound();

  const settings = await loadPageSettings();
  const content = fillPageVariables(page.content, {
    productionDays: readNumber(settings, "production_days"),
    expressDays: readNumber(settings, "express_production_days"),
    proofExpiryDays: readNumber(settings, "proof_expiry_days"),
    minOrderQuantity: readNumber(settings, "min_order_quantity"),
    taxRate: taxRate(settings),
    companyName: readText(settings, "company_legal_name") ?? OPERATOR_NAME,
  });
  const usedBlocks = blocksIn(content);
  const [data, related] = await Promise.all([
    loadPageBlockData(usedBlocks, settings),
    // Yardım ve kurumsal sayfaların altında diğer yardım sayfaları
    page.group === "LEGAL"
      ? []
      : prisma.sitePage.findMany({
          where: { isActive: true, group: "HELP", slug: { not: page.slug } },
          orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
          select: { slug: true, title: true },
        }),
  ]);

  // SSS bloğu olan sayfada Google'ın soru-cevap gösterimi
  const faqLd =
    usedBlocks.includes("sss") && data.faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: data.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        }
      : null;

  return (
    <div className="shell max-w-3xl py-12">
      {faqLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqLd) }} />
      )}
      <Link href="/" className="text-ink-muted text-sm hover:underline">
        ← Ana sayfa
      </Link>

      <h1 className="display-lg mt-4">{page.title}</h1>
      {page.description && <p className="lede mt-4">{page.description}</p>}
      {page.group === "LEGAL" && (
        <p className="text-ink-muted spec mt-2 text-sm">
          Son güncelleme: {page.updatedAt.toLocaleDateString("tr-TR")}
        </p>
      )}

      <div className="mt-8">
        <RichText
          blocks={parseBody(content)}
          renderBlock={(name) => (isPageBlock(name) ? <PageBlock name={name} data={data} /> : null)}
        />
      </div>

      {related.length > 0 && (
        <nav className="border-line mt-14 border-t pt-6" aria-label="Yardım">
          <p className="text-ink-muted mb-3 text-xs tracking-wide uppercase">Yardım</p>
          <ul className="flex flex-wrap gap-2">
            {related.map((item) => (
              <li key={item.slug}>
                <Link href={`/${item.slug}`} className="btn btn-ghost px-3 py-1.5 text-sm">
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
