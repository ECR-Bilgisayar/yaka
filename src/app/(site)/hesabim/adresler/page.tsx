import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AddressManager, type AddressRow } from "../_components/address-manager";

export const metadata = { title: "Adreslerim" };

export default async function AddressesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/giris?devam=/hesabim/adresler");

  const addresses = await prisma.address.findMany({
    where: { userId: user.id },
    orderBy: [{ kind: "asc" }, { isDefault: "desc" }, { createdAt: "desc" }],
  });

  const rows: AddressRow[] = addresses.map((address) => ({
    id: address.id,
    kind: address.kind,
    title: address.title,
    recipient: address.recipient,
    phone: address.phone,
    city: address.city,
    district: address.district,
    line: address.line,
    postCode: address.postCode,
    isDefault: address.isDefault,
  }));

  return <AddressManager addresses={rows} />;
}
