import { prisma } from "@/lib/prisma";
import { CustomerEditor } from "./_components/customer-editor";

export const metadata = { title: "Müşteriler" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ ara?: string }>;
}) {
  const query = (await searchParams).ara?.trim();

  const customers = await prisma.user.findMany({
    where: query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            { phone: { contains: query } },
            { company: { companyName: { contains: query, mode: "insensitive" } } },
            { company: { taxNumber: { contains: query } } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      accountType: true,
      role: true,
      isTrusted: true,
      deletedAt: true,
      discountRate: true,
      createdAt: true,
      company: { select: { companyName: true, taxNumber: true } },
      _count: { select: { orders: true } },
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Müşteriler</h1>
        <p className="text-ink-muted mt-1 text-sm">
          Cari çalışılan hesaplar havale ile ödeyebilir ve kendilerine özel indirim tanımlanabilir.
        </p>
      </header>

      <form className="flex max-w-md gap-2">
        <input
          name="ara"
          defaultValue={query}
          className="field py-2 text-sm"
          placeholder="Ad, firma, e-posta, telefon, VKN"
        />
        <button type="submit" className="btn btn-ghost px-3 py-2 text-sm">
          Ara
        </button>
      </form>

      <section className="panel overflow-hidden">
        {customers.length === 0 ? (
          <p className="text-ink-muted px-4 py-12 text-center text-sm">
            {query ? "Aramaya uyan müşteri yok." : "Henüz kayıtlı müşteri yok."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-ink-muted border-line border-b text-left text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Firma / Ad</th>
                  <th className="px-4 py-2.5 font-medium">İletişim</th>
                  <th className="px-4 py-2.5 font-medium">Tip</th>
                  <th className="px-4 py-2.5 text-right font-medium">Sipariş</th>
                  <th className="px-4 py-2.5 text-right font-medium">İndirim</th>
                  <th className="px-4 py-2.5 text-right font-medium">Kayıt</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id} className="border-line-soft border-b last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        {customer.company?.companyName ?? customer.name}
                      </p>
                      {customer.company && (
                        <p className="text-ink-muted spec text-xs">
                          VKN {customer.company.taxNumber}
                        </p>
                      )}
                    </td>
                    <td className="text-ink-soft px-4 py-3">
                      <p className="truncate">{customer.deletedAt ? "—" : customer.email}</p>
                      {customer.phone && <p className="spec text-xs">{customer.phone}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge">
                        {customer.accountType === "CORPORATE" ? "Kurumsal" : "Bireysel"}
                      </span>
                      {customer.isTrusted && <span className="badge ml-1">cari</span>}
                      {customer.role === "ADMIN" && <span className="badge ml-1">yönetici</span>}
                      {customer.deletedAt && (
                        <span
                          className="badge ml-1"
                          title={`Müşteri hesabını ${customer.deletedAt.toLocaleDateString("tr-TR")} tarihinde kapattı (KVKK)`}
                        >
                          kapatıldı
                        </span>
                      )}
                    </td>
                    <td className="spec px-4 py-3 text-right">{customer._count.orders}</td>
                    <td className="spec px-4 py-3 text-right">
                      {customer.discountRate ? `%${Number(customer.discountRate)}` : "—"}
                    </td>
                    <td className="text-ink-muted spec px-4 py-3 text-right text-xs">
                      {customer.createdAt.toLocaleDateString("tr-TR")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {/* Kapatılmış hesap düzenlenmez; siparişleri kayıt olarak durur */}
                      {!customer.deletedAt && (
                        <CustomerEditor
                          customer={{
                            id: customer.id,
                            name: customer.name,
                            email: customer.email,
                            phone: customer.phone,
                            accountType: customer.accountType,
                            role: customer.role,
                            isTrusted: customer.isTrusted,
                            discountRate:
                              customer.discountRate === null ? null : Number(customer.discountRate),
                          }}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
