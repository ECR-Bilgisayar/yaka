import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { AccountNav } from "./_components/account-nav";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/giris?devam=/hesabim");

  return (
    <div className="shell py-12 lg:py-16">
      <div className="rule">
        <p className="eyebrow">Hesabım</p>
      </div>

      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="display-lg">{user.name}</h1>
        <p className="text-ink-muted text-sm">{user.email}</p>
      </div>

      <AccountNav />

      <div className="mt-8">{children}</div>
    </div>
  );
}
