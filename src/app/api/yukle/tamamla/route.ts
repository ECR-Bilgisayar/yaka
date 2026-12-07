import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getObjectStart, headObject } from "@/lib/storage";
import { UPLOAD_KINDS, registerUpload, verifyUploadTicket } from "@/lib/upload-service";

/**
 * Doğrudan yükleme 2. adım: tarayıcı dosyayı S3'e koyduktan sonra çağırır.
 * Jeton anahtarın bu kullanıcıya verildiğini, HEAD isteği dosyanın gerçekten
 * ve beyan edilen boyutta yüklendiğini doğrular; sonra kayıt açılır.
 */

const schema = z.object({
  key: z.string().min(1).max(400),
  ticket: z.string().min(10).max(200),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(120),
  sizeBytes: z.number().int().positive(),
  kind: z.enum(UPLOAD_KINDS),
});

/** PNG/JPEG ölçü bilgisi için okunan baş kısım */
const HEAD_BYTES = 256 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Oturumunuz kapanmış, yeniden giriş yapın." },
      { status: 401 },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  const { key, ticket, fileName, mimeType, sizeBytes, kind } = parsed.data;

  if (!verifyUploadTicket(ticket, { key, kind, mimeType, sizeBytes, userId: user.id })) {
    return NextResponse.json({ error: "Yükleme doğrulanamadı." }, { status: 403 });
  }

  const already = await prisma.upload.findUnique({
    where: { storageKey: key },
    select: { id: true },
  });
  if (already) return NextResponse.json({ error: "Bu dosya zaten kaydedildi." }, { status: 409 });

  const stored = await headObject(key);
  if (!stored || stored.sizeBytes !== sizeBytes) {
    return NextResponse.json(
      { error: "Dosya depoya ulaşmamış görünüyor. Tekrar deneyin." },
      { status: 400 },
    );
  }

  const needsHead = mimeType === "image/png" || mimeType === "image/jpeg";
  const head = needsHead ? await getObjectStart(key, Math.min(HEAD_BYTES, sizeBytes)) : null;

  const result = await registerUpload({ user, kind, key, fileName, mimeType, sizeBytes, head });
  return NextResponse.json(result);
}
