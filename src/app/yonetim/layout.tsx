import Link from "next/link";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "./_components/admin-nav";

export const metadata = {
  title: "Yönetim",
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect("/giris?devam=/yonetim");

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="border-line bg-ink text-paper shrink-0 border-b lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-5 lg:block">
          <Link href="/" className="font-display block text-lg font-bold tracking-tight">
            Yaka İpi
          </Link>
          <p className="text-paper/50 mt-0.5 text-xs">Yönetim Paneli</p>
        </div>
        <AdminNav />
        <div className="border-paper/10 mt-auto hidden border-t px-5 py-4 lg:block">
          <p className="text-paper/80 truncate text-sm">{admin.name}</p>
          <p className="text-paper/40 truncate text-xs">{admin.email}</p>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
