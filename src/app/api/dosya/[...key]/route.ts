import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getObject, isSafeKey } from "@/lib/storage";
import type { UploadKind } from "@/generated/prisma/enums";

/** Herkese açık türler — şablon, örnek tasarım ve ürün görselleri */
const PUBLIC_KINDS: UploadKind[] = ["TEMPLATE", "SAMPLE"];

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key: segments } = await params;
  const key = segments.join("/");

  if (!isSafeKey(key)) {
    return NextResponse.json({ error: "Geçersiz adres." }, { status: 400 });
  }

  const upload = await prisma.upload.findUnique({
    where: { storageKey: key },
    select: { id: true, kind: true, mimeType: true, originalName: true, uploadedById: true },
  });

  if (!upload) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 });
  }

  // Müşteri tasarımları, onay görselleri ve dekontlar herkese açık değil
  if (!PUBLIC_KINDS.includes(upload.kind)) {
    const user = await getCurrentUser();
    const isOwner = user && upload.uploadedById === user.id;
    const isAdmin = user?.role === "ADMIN";

    // Onay görselini ve faturayı yönetici yükler; siparişin sahibi de görebilmeli
    const isRecipient =
      !isOwner &&
      !isAdmin &&
      user &&
      ((upload.kind === "PROOF" &&
        (await prisma.proof.count({
          where: { uploadId: upload.id, order: { userId: user.id } },
        })) > 0) ||
        (upload.kind === "INVOICE" &&
          (await prisma.invoice.count({
            where: { uploadId: upload.id, order: { userId: user.id } },
          })) > 0));

    if (!isOwner && !isAdmin && !isRecipient) {
      return NextResponse.json({ error: "Bu dosyaya erişim yetkiniz yok." }, { status: 403 });
    }
  }

  const body = await getObject(key);
  if (!body) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": upload.mimeType || "application/octet-stream",
      "Content-Length": String(body.byteLength),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(upload.originalName)}`,
      "Cache-Control": PUBLIC_KINDS.includes(upload.kind)
        ? "public, max-age=31536000, immutable"
        : "private, no-store",
    },
  });
}
