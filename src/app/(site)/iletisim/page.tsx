import Link from "next/link";
import type { Metadata } from "next";

import { loadSettings, readText } from "@/lib/settings";

export const metadata: Metadata = { title: "İletişim" };

export default async function ContactPage() {
  const settings = await loadSettings([
    "whatsapp_number",
    "contact_email",
    "contact_phone",
    "company_legal_name",
    "company_address",
  ]);

  const whatsapp = readText(settings, "whatsapp_number");
  const email = readText(settings, "contact_email");
  const phone = readText(settings, "contact_phone");
  const legalName = readText(settings, "company_legal_name");
  const address = readText(settings, "company_address");

  const channels = [
    whatsapp && {
      label: "WhatsApp",
      value: whatsapp,
      href: `https://wa.me/${whatsapp.replace(/\D/g, "")}`,
    },
    email && { label: "E-posta", value: email, href: `mailto:${email}` },
    phone && { label: "Telefon", value: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` },
  ].filter((channel): channel is { label: string; value: string; href: string } =>
    Boolean(channel),
  );

  return (
    <div className="shell max-w-3xl py-16">
      <p className="eyebrow">İletişim</p>
      <h1 className="display-lg mt-4">Size nasıl yardımcı olabiliriz?</h1>
      <p className="lede mt-5 max-w-lg">
        Sipariş öncesi sorularınız için aşağıdaki kanallardan ulaşın, teklif almak için doğrudan
        teklif formunu doldurun.
      </p>

      {channels.length > 0 ? (
        <ul className="border-line divide-line mt-10 divide-y border-t">
          {channels.map((channel) => (
            <li key={channel.label} className="flex items-center justify-between gap-4 py-5">
              <span className="text-ink-muted spec text-xs tracking-wide uppercase">
                {channel.label}
              </span>
              <a
                href={channel.href}
                target={channel.label === "WhatsApp" ? "_blank" : undefined}
                rel={channel.label === "WhatsApp" ? "noreferrer" : undefined}
                className="text-flame-600 text-lg font-medium hover:underline"
              >
                {channel.value}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted mt-10">
          İletişim kanalları yakında burada olacak — bu sırada teklif formunu kullanabilirsiniz.
        </p>
      )}

      {(legalName || address) && (
        <div className="border-line mt-10 border-t pt-6">
          {legalName && <p className="text-ink font-medium">{legalName}</p>}
          {address && <p className="text-ink-soft mt-1 text-sm whitespace-pre-line">{address}</p>}
        </div>
      )}

      <Link href="/teklif" className="btn btn-primary mt-10">
        Teklif formunu doldur
      </Link>
    </div>
  );
}
