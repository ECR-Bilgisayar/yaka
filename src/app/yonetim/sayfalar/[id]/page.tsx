import Link from "next/link";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { faqsToText, parseFaqs } from "@/lib/landing";
import { siteUrl } from "@/lib/site";
import { LandingForm } from "../_components/landing-form";

export const metadata = { title: "Açılış Sayfası" };

export default async function EditLandingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const page = await prisma.landingPage.findUnique({ where: { id } });
  if (!page) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/yonetim/sayfalar" className="text-ink-muted text-sm hover:underline">
          ← Açılış sayfaları
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{page.heading}</h1>
      </div>

      <LandingForm
        siteHost={new URL(siteUrl("/")).host}
        values={{
          id: page.id,
          slug: page.slug,
          title: page.title,
          description: page.description,
          heading: page.heading,
          intro: page.intro,
          body: page.body,
          productKind: page.productKind ?? "",
          showPriceTable: page.showPriceTable,
          faqsText: faqsToText(parseFaqs(page.faqs)),
          isActive: page.isActive,
          sortOrder: page.sortOrder,
        }}
      />
    </div>
  );
}
