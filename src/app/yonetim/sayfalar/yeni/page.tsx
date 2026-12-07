import Link from "next/link";

import { siteUrl } from "@/lib/site";
import { LandingForm } from "../_components/landing-form";

export const metadata = { title: "Yeni Açılış Sayfası" };

export default function NewLandingPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/yonetim/sayfalar" className="text-ink-muted text-sm hover:underline">
          ← Açılış sayfaları
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Yeni açılış sayfası</h1>
      </div>

      <LandingForm
        siteHost={new URL(siteUrl("/")).host}
        values={{
          slug: "",
          title: "",
          description: "",
          heading: "",
          intro: "",
          body: "",
          productKind: "LANYARD",
          showPriceTable: true,
          faqsText: "",
          isActive: false,
          sortOrder: 0,
        }}
      />
    </div>
  );
}
