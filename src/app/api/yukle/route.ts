import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { buildStorageKey, fileUrl, putObject } from "@/lib/storage";
import {
  ACCEPTED_DESIGN_TYPES,
  ACCEPTED_IMAGE_TYPES,
  MAX_DESIGN_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from "@/lib/storage-constants";
import { readImageInfo, MIN_PRINT_DPI } from "@/lib/image-info";
import type { UploadKind } from "@/generated/prisma/enums";

/** Sadece yöneticinin yükleyebileceği türler */
const ADMIN_ONLY: UploadKind[] = ["TEMPLATE", "SAMPLE", "PROOF"];

const KIND_PREFIX: Record<UploadKind, string> = {
  DESIGN: "tasarim",
  PROOF: "onay",
  RECEIPT: "dekont",
  TEMPLATE: "sablon",
  SAMPLE: "ornek",
  OTHER: "diger",
};

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Dosya yüklemek için giriş yapmanız gerekiyor." },
      { status: 401 },
    );
  }

  const formData = await request.formData();
  const file = formData.get("dosya");
  const kind = (formData.get("tur") as UploadKind | null) ?? "DESIGN";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 400 });
  }

  if (ADMIN_ONLY.includes(kind) && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Bu tür için yetkiniz yok." }, { status: 403 });
  }

  const isImageKind = kind === "TEMPLATE" || kind === "SAMPLE" || kind === "OTHER";
  const accepted: readonly string[] = isImageKind
    ? [...ACCEPTED_IMAGE_TYPES, ...ACCEPTED_DESIGN_TYPES]
    : ACCEPTED_DESIGN_TYPES;
  const maxSize = isImageKind ? MAX_IMAGE_SIZE_BYTES : MAX_DESIGN_SIZE_BYTES;

  if (!accepted.includes(file.type)) {
    return NextResponse.json(
      { error: `Bu dosya tipi kabul edilmiyor (${file.type || "bilinmiyor"}).` },
      { status: 415 },
    );
  }

  if (file.size > maxSize) {
    return NextResponse.json(
      { error: `Dosya çok büyük. En fazla ${Math.round(maxSize / 1024 / 1024)} MB.` },
      { status: 413 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const key = buildStorageKey(KIND_PREFIX[kind] ?? "diger", file.name);

  await putObject({ key, body: buffer, contentType: file.type });

  // Ölçü/çözünürlük kontrolü — sadece PNG/JPEG'de mümkün.
  // Okunamayan tiplerde isValid null bırakılır: "hatalı" demek yanlış olur,
  // dosyayı üretim öncesi biz kontrol edeceğiz.
  const info = readImageInfo(buffer, file.type);
  const isValid = info ? (info.dpi === null ? null : info.dpi >= MIN_PRINT_DPI) : null;

  const upload = await prisma.upload.create({
    data: {
      kind,
      storageKey: key,
      url: fileUrl(key, { isPublic: isImageKind }),
      originalName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      widthPx: info?.widthPx ?? null,
      heightPx: info?.heightPx ?? null,
      dpi: info?.dpi ?? null,
      isValid,
      uploadedById: user.id,
    },
  });

  return NextResponse.json({
    id: upload.id,
    url: upload.url,
    originalName: upload.originalName,
    mimeType: upload.mimeType,
    sizeBytes: upload.sizeBytes,
    widthPx: upload.widthPx,
    heightPx: upload.heightPx,
    dpi: upload.dpi,
    isValid: upload.isValid,
  });
}
