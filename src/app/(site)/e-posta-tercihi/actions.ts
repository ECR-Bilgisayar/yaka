"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/cart-reminders";

export async function setReminderPreference(formData: FormData) {
  const userId = String(formData.get("u") ?? "");
  const token = String(formData.get("t") ?? "");
  const optOut = formData.get("tercih") === "cik";

  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) return;

  await prisma.user.updateMany({ where: { id: userId }, data: { remindersOptOut: optOut } });
  revalidatePath("/e-posta-tercihi");
}
