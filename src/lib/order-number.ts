import { prisma } from "@/lib/prisma";

/**
 * YI-2026-0001 biçiminde sipariş numarası üretir.
 * Yıl içindeki sayaç, o yıla ait sipariş sayısından türetilir; eşzamanlı
 * siparişlerde çakışma olursa benzersiz kısıt tetiklenir ve yeniden denenir.
 */
export async function generateOrderNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `YI-${year}-`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await prisma.order.findFirst({
      where: { orderNumber: { startsWith: prefix } },
      orderBy: { orderNumber: "desc" },
      select: { orderNumber: true },
    });

    const lastSeq = last ? Number(last.orderNumber.slice(prefix.length)) : 0;
    const candidate = `${prefix}${String(lastSeq + 1 + attempt).padStart(4, "0")}`;

    const exists = await prisma.order.findUnique({
      where: { orderNumber: candidate },
      select: { id: true },
    });

    if (!exists) return candidate;
  }

  // Son çare: zaman damgalı numara
  return `${prefix}${Date.now().toString().slice(-6)}`;
}
