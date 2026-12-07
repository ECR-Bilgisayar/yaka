import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { hit, tooManyMessage } from "@/lib/rate-limit";
import { putObject } from "@/lib/storage";
import { checkUpload, registerUpload } from "@/lib/upload-service";
import type { UploadKind } from "@/generated/prisma/enums";

/**
 * Sunucu üzerinden yükleme: dosya bu istekle gelir, depoya buradan yazılır.
 *
 * S3 tanımlıysa istemci önce doğrudan yüklemeyi dener (/api/yukle/imza);
 * bu rota yerel depolamada ve doğrudan yükleme başarısız olduğunda yedek
 * olarak kullanılır. Barındırma ortamının istek boyutu sınırı (Vercel'de
 * ~4,5 MB) burada geçerlidir.
 */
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

  const formData = await request.formData();
  const file = formData.get("dosya");
  const kind = (formData.get("tur") as UploadKind | null) ?? "DESIGN";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 400 });
  }

  const check = checkUpload({
    user,
    kind,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  });
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });

  const buffer = Buffer.from(await file.arrayBuffer());
  await putObject({ key: check.key, body: buffer, contentType: file.type });

  const result = await registerUpload({
    user,
    kind,
    key: check.key,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    head: buffer,
  });

  return NextResponse.json(result);
}
