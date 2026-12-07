import { createHmac, timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { buildStorageKey, fileUrl } from "@/lib/storage";
import {
  ACCEPTED_DESIGN_TYPES,
  ACCEPTED_IMAGE_TYPES,
  ACCEPTED_INVOICE_TYPES,
  MAX_DESIGN_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_INVOICE_SIZE_BYTES,
} from "@/lib/storage-constants";
import { readImageInfo, MIN_PRINT_DPI } from "@/lib/image-info";
import type { UploadKind } from "@/generated/prisma/enums";

/**
 * Dosya yükleme kuralları — sunucu üzerinden yükleme (/api/yukle) ve
 * doğrudan S3 yüklemesi (/api/yukle/imza → /api/yukle/tamamla) aynı
 * kontrollerden geçer.
 */

export const UPLOAD_KINDS = [
  "DESIGN",
  "PROOF",
  "RECEIPT",
  "TEMPLATE",
  "SAMPLE",
  "OTHER",
  "INVOICE",
] as const;

/** Sadece yöneticinin yükleyebileceği türler */
const ADMIN_ONLY: UploadKind[] = ["TEMPLATE", "SAMPLE", "PROOF", "INVOICE"];

const KIND_PREFIX: Record<UploadKind, string> = {
  DESIGN: "tasarim",
  PROOF: "onay",
  RECEIPT: "dekont",
  TEMPLATE: "sablon",
  SAMPLE: "ornek",
  OTHER: "diger",
  INVOICE: "fatura",
};

/** Herkese açık servis edilen türler (şablon, örnek ve ürün görselleri) */
export const PUBLIC_UPLOAD_KINDS: UploadKind[] = ["TEMPLATE", "SAMPLE", "OTHER"];

type Uploader = { id: string; role: string };

export type UploadCheck = { ok: true; key: string } | { ok: false; status: number; error: string };

/** Tür, yetki, dosya tipi ve boyut kontrolü; geçerse depolama anahtarı üretir */
export function checkUpload(params: {
  user: Uploader;
  kind: UploadKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): UploadCheck {
  const { user, kind, fileName, mimeType, sizeBytes } = params;

  if (!(UPLOAD_KINDS as readonly string[]).includes(kind)) {
    return { ok: false, status: 400, error: "Geçersiz dosya türü." };
  }
  if (ADMIN_ONLY.includes(kind) && user.role !== "ADMIN") {
    return { ok: false, status: 403, error: "Bu tür için yetkiniz yok." };
  }

  const isImageKind = PUBLIC_UPLOAD_KINDS.includes(kind);
  const accepted: readonly string[] =
    kind === "INVOICE"
      ? ACCEPTED_INVOICE_TYPES
      : isImageKind
        ? [...ACCEPTED_IMAGE_TYPES, ...ACCEPTED_DESIGN_TYPES]
        : ACCEPTED_DESIGN_TYPES;
  const maxSize =
    kind === "INVOICE"
      ? MAX_INVOICE_SIZE_BYTES
      : isImageKind
        ? MAX_IMAGE_SIZE_BYTES
        : MAX_DESIGN_SIZE_BYTES;

  if (!accepted.includes(mimeType)) {
    return {
      ok: false,
      status: 415,
      error: `Bu dosya tipi kabul edilmiyor (${mimeType || "bilinmiyor"}).`,
    };
  }
  if (sizeBytes <= 0 || sizeBytes > maxSize) {
    return {
      ok: false,
      status: 413,
      error: `Dosya çok büyük. En fazla ${Math.round(maxSize / 1024 / 1024)} MB.`,
    };
  }

  return { ok: true, key: buildStorageKey(KIND_PREFIX[kind], fileName) };
}

/**
 * Doğrudan yüklemede istemci, imza adımında aldığı anahtarı tamamlama
 * adımında geri gönderir. Bu jeton anahtarın o kullanıcıya, o tür/tip/boyut
 * için verildiğini kanıtlar — başkasının anahtarını kendi adına kaydedemez.
 */
function secret() {
  return process.env.AUTH_SECRET ?? "yaka-ipi-dev";
}

export function signUploadTicket(parts: {
  key: string;
  kind: UploadKind;
  mimeType: string;
  sizeBytes: number;
  userId: string;
}) {
  return createHmac("sha256", secret())
    .update([parts.key, parts.kind, parts.mimeType, parts.sizeBytes, parts.userId].join("|"))
    .digest("base64url");
}

export function verifyUploadTicket(
  ticket: string,
  parts: Parameters<typeof signUploadTicket>[0],
): boolean {
  const expected = Buffer.from(signUploadTicket(parts));
  const given = Buffer.from(ticket);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Depoya yazılmış dosyayı kaydeder ve istemciye dönecek özeti verir */
export async function registerUpload(params: {
  user: Uploader;
  kind: UploadKind;
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Dosyanın başı — PNG/JPEG ölçü/DPI kontrolü için; yoksa kontrol atlanır */
  head: Buffer | null;
}) {
  const { user, kind, key, fileName, mimeType, sizeBytes, head } = params;

  // Okunamayan tiplerde isValid null: "hatalı" demek yanlış olur, üretim
  // öncesi biz kontrol ederiz.
  const info = head ? readImageInfo(head, mimeType) : null;
  const isValid = info ? (info.dpi === null ? null : info.dpi >= MIN_PRINT_DPI) : null;

  const upload = await prisma.upload.create({
    data: {
      kind,
      storageKey: key,
      url: fileUrl(key, { isPublic: PUBLIC_UPLOAD_KINDS.includes(kind) }),
      originalName: fileName,
      mimeType,
      sizeBytes,
      widthPx: info?.widthPx ?? null,
      heightPx: info?.heightPx ?? null,
      dpi: info?.dpi ?? null,
      isValid,
      uploadedById: user.id,
    },
  });

  return {
    id: upload.id,
    url: upload.url,
    originalName: upload.originalName,
    mimeType: upload.mimeType,
    sizeBytes: upload.sizeBytes,
    widthPx: upload.widthPx,
    heightPx: upload.heightPx,
    dpi: upload.dpi,
    isValid: upload.isValid,
  };
}
