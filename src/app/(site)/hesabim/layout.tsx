import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AccountNav } from "./_components/account-nav";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentUser();
  if (!session) redirect("/giris?devam=/hesabim");

  // Oturumdaki ad girişteki haliyle kalır; Hesap bilgileri'nden değişince
  // başlık güncel görünsün diye veritabanından okunur
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      name: true,
      email: true,
      accountType: true,
      company: { select: { companyName: true } },
    },
  });
  if (!user) redirect("/giris");

  return (
    <div className="shell py-12 lg:py-16">
      <div className="rule">
        <p className="eyebrow">Hesabım</p>
      </div>

      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="display-lg">{user.name}</h1>
          {user.accountType === "CORPORATE" && user.company && (
            <p className="text-ink-soft mt-2">{user.company.companyName}</p>
          )}
        </div>
        <p className="text-ink-muted text-sm">{user.email}</p>
      </div>

      <AccountNav />

      <div className="mt-8">{children}</div>
    </div>
  );
}
