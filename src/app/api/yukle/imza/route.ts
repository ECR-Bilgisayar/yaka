import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { hit, tooManyMessage } from "@/lib/rate-limit";
import { createUploadUrl, storageDriver } from "@/lib/storage";
import { UPLOAD_KINDS, checkUpload, signUploadTicket } from "@/lib/upload-service";

/**
 * Doğrudan yükleme 1. adım: kontrolleri yapar, tarayıcıya süreli bir S3 PUT
 * adresi ve tamamlama jetonu verir. S3 tanımlı değilse { mode: "server" }
 * döner; istemci sunucu üzerinden yüklemeye geçer.
 */

const schema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(120),
  sizeBytes: z.number().int().positive(),
  kind: z.enum(UPLOAD_KINDS),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Dosya yüklemek için giriş yapmanız gerekiyor." },
      { status: 401 },
    );
  }

  // Yükleme sınırı — müşteri başına; yöneticiler (ürün görseli, onay görseli) muaf
  if (user.role !== "ADMIN") {
    const limited = await hit("upload", user.id);
    if (!limited.ok) {
      return NextResponse.json(
        { error: tooManyMessage(limited.retryAfterSeconds) },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } },
      );
    }
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  const { fileName, mimeType, sizeBytes, kind } = parsed.data;

  if (storageDriver() !== "s3") return NextResponse.json({ mode: "server" });

  const check = checkUpload({ user, kind, fileName, mimeType, sizeBytes });
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

  const uploadUrl = await createUploadUrl({ key: check.key, contentType: mimeType, sizeBytes });
  if (!uploadUrl) return NextResponse.json({ mode: "server" });

  return NextResponse.json({
    mode: "direct",
    uploadUrl,
    key: check.key,
    ticket: signUploadTicket({ key: check.key, kind, mimeType, sizeBytes, userId: user.id }),
  });
}
