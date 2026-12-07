import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import { Brand } from "@/components/brand";
import { AdminNav } from "./_components/admin-nav";
import { logoutAction } from "@/app/(auth)/actions";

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
          <Brand height={38} onDark priority />
          <p className="text-paper/50 mt-1.5 text-xs">Yönetim Paneli</p>
        </div>
        <AdminNav />
        <div className="border-paper/10 mt-auto hidden border-t px-5 py-4 lg:block">
          <p className="text-paper/80 truncate text-sm">{admin.name}</p>
          <p className="text-paper/40 truncate text-xs">{admin.email}</p>
          <form action={logoutAction} className="mt-3">
            <button
              type="submit"
              className="text-paper/60 hover:text-paper text-xs underline underline-offset-2"
            >
              Çıkış yap
            </button>
          </form>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
