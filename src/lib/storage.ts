import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";

/**
 * S3 uyumlu dosya depolama (Cloudflare R2 / MinIO / AWS S3).
 *
 * Tasarım dosyaları büyük olabildiği için yükleme sunucudan geçmez:
 * istemci presigned URL alır ve doğrudan bucket'a yükler.
 */

const bucket = process.env.S3_BUCKET ?? "yaka-ipi";
const publicBase = process.env.S3_PUBLIC_BASE_URL ?? "";

let client: S3Client | null = null;

export function getS3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return client;
}

export function isStorageConfigured() {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY,
  );
}

/** Baskıya uygun dosya tipleri — konfigüratörde de aynı liste gösterilir */
export const ACCEPTED_DESIGN_TYPES = [
  "application/pdf",
  "application/postscript", // .ai, .eps
  "image/vnd.adobe.photoshop",
  "image/png",
  "image/jpeg",
  "image/tiff",
  "image/svg+xml",
] as const;

export const MAX_DESIGN_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

function sanitize(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 120);
}

export function buildStorageKey(prefix: string, originalName: string) {
  const date = new Date().toISOString().slice(0, 10);
  return `${prefix}/${date}/${randomUUID()}-${sanitize(originalName)}`;
}

export async function createUploadUrl(params: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}) {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ContentType: params.contentType,
  });

  return getSignedUrl(getS3(), command, {
    expiresIn: params.expiresInSeconds ?? 900,
  });
}

/** Müşteri tasarım dosyaları herkese açık olmamalı; indirme linki imzalanır. */
export async function createDownloadUrl(key: string, expiresInSeconds = 900) {
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return getSignedUrl(getS3(), command, { expiresIn: expiresInSeconds });
}

/** Şablon, örnek dosya gibi herkese açık içerikler için doğrudan URL */
export function publicUrl(key: string) {
  if (!publicBase) return key;
  return `${publicBase.replace(/\/$/, "")}/${key}`;
}
