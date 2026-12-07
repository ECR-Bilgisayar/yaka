import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";
import { PrivacySection } from "./privacy-section";

export const metadata = { title: "Hesap bilgileri" };

export default async function AccountInfoPage() {
  const session = await getCurrentUser();
  if (!session) redirect("/giris?devam=/hesabim/bilgiler");

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      email: true,
      name: true,
      phone: true,
      accountType: true,
      passwordHash: true,
      company: {
        select: { companyName: true, taxOffice: true, taxNumber: true, isEInvoice: true },
      },
    },
  });
  if (!user) redirect("/giris");

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
      <ProfileForm
        email={user.email}
        values={{
          name: user.name,
          phone: user.phone ?? "",
          accountType: user.accountType,
          company: {
            companyName: user.company?.companyName ?? "",
            taxOffice: user.company?.taxOffice ?? "",
            taxNumber: user.company?.taxNumber ?? "",
            isEInvoice: user.company?.isEInvoice ?? false,
          },
        }}
      />
      <PasswordForm hasPassword={Boolean(user.passwordHash)} />
      {session.role !== "ADMIN" && <PrivacySection hasPassword={Boolean(user.passwordHash)} />}
    </div>
  );
}
