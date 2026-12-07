import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, unlink, stat } from "node:fs/promises";
import path from "node:path";

/**
 * Dosya depolama.
 *
 * İki sürücü var:
 *   - "s3"    → S3 uyumlu servis (Cloudflare R2 / MinIO / AWS S3)
 *   - "local" → proje içinde .data/uploads (S3 bilgileri girilene kadar)
 *
 * Moka ve bucket bilgileri gelmeden de sipariş akışının uçtan uca test
 * edilebilmesi için yerel sürücü şart; aksi halde konfigüratör hiç denenemez.
 * Depolanan anahtar (storageKey) her iki sürücüde de aynı biçimde olduğu için
 * S3'e geçiş sadece .env doldurmakla tamamlanır.
 */

const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

export function isS3Configured() {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY,
  );
}

export function storageDriver(): "s3" | "local" {
  return isS3Configured() ? "s3" : "local";
}

let client: S3Client | null = null;

function getS3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      // SDK'nın varsayılan CRC32 sağlaması imzalı PUT adresine boş gövdenin
      // sağlamasını gömüyor; Supabase / R2 gibi S3 uyumlu servisler tarayıcıdan
      // gelen gerçek dosyayı bu yüzden reddediyor. Sağlama sadece zorunlu
      // işlemlerde eklensin.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return client;
}

const bucket = () => process.env.S3_BUCKET ?? "yaka-ipi";

// Dosya tipi ve boyut kısıtları istemcide de gerekiyor; storage-constants'ta
export {
  ACCEPTED_DESIGN_TYPES,
  ACCEPTED_IMAGE_TYPES,
  MAX_DESIGN_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  DESIGN_ACCEPT_ATTR,
} from "@/lib/storage-constants";

// ------------------------------------------------------------------- anahtarlar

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

/** Dizin dışına çıkmaya çalışan anahtarları reddeder */
export function isSafeKey(key: string) {
  return (
    key.length > 0 &&
    !key.startsWith("/") &&
    !key.includes("..") &&
    !key.includes("\\") &&
    /^[\w./\-]+$/.test(key)
  );
}

// --------------------------------------------------------------------- işlemler

export async function putObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<void> {
  if (!isSafeKey(params.key)) throw new Error("Geçersiz dosya anahtarı.");

  if (storageDriver() === "s3") {
    await getS3().send(
      new PutObjectCommand({
        Bucket: bucket(),
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
      }),
    );
    return;
  }

  const target = path.join(LOCAL_ROOT, params.key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, params.body);
}

export async function getObject(key: string): Promise<Buffer | null> {
  if (!isSafeKey(key)) return null;

  if (storageDriver() === "s3") {
    try {
      const result = await getS3().send(
        new GetObjectCommand({ Bucket: bucket(), Key: key }),
      );
      const bytes = await result.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  }

  const target = path.join(LOCAL_ROOT, key);
  try {
    await stat(target);
    return await readFile(target);
  } catch {
    return null;
  }
}

export async function deleteObject(key: string): Promise<void> {
  if (!isSafeKey(key)) return;

  if (storageDriver() === "s3") {
    await getS3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
    return;
  }

  try {
    await unlink(path.join(LOCAL_ROOT, key));
  } catch {
    // dosya zaten yoksa sorun değil
  }
}

// ------------------------------------------------------- doğrudan yükleme

/**
 * Tarayıcının dosyayı sunucudan geçirmeden doğrudan S3'e koyması için süreli
 * PUT adresi. Büyük baskı dosyaları (100 MB'a kadar) böylece uygulama
 * sunucusunun istek boyutu sınırına takılmaz. Yerel sürücüde null döner;
 * çağıran taraf sunucu üzerinden yüklemeye düşer.
 */
export async function createUploadUrl(params: {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresInSeconds?: number;
}): Promise<string | null> {
  if (storageDriver() !== "s3" || !isSafeKey(params.key)) return null;
  const command = new PutObjectCommand({
    Bucket: bucket(),
    Key: params.key,
    ContentType: params.contentType,
    ContentLength: params.sizeBytes,
  });
  return getSignedUrl(getS3(), command, { expiresIn: params.expiresInSeconds ?? 900 });
}

/** Nesnenin boyutu — doğrudan yüklemenin gerçekten tamamlandığını doğrulamak için */
export async function headObject(key: string): Promise<{ sizeBytes: number } | null> {
  if (!isSafeKey(key)) return null;

  if (storageDriver() === "s3") {
    try {
      const result = await getS3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
      return { sizeBytes: Number(result.ContentLength ?? 0) };
    } catch {
      return null;
    }
  }

  try {
    const info = await stat(path.join(LOCAL_ROOT, key));
    return { sizeBytes: info.size };
  } catch {
    return null;
  }
}

/** Dosyanın yalnızca başı — PNG/JPEG ölçü ve DPI bilgisi başlıkta durur */
export async function getObjectStart(key: string, bytes: number): Promise<Buffer | null> {
  if (!isSafeKey(key)) return null;

  if (storageDriver() === "s3") {
    try {
      const result = await getS3().send(
        new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=0-${bytes - 1}` }),
      );
      const body = await result.Body?.transformToByteArray();
      return body ? Buffer.from(body) : null;
    } catch {
      return null;
    }
  }

  const whole = await getObject(key);
  return whole ? whole.subarray(0, bytes) : null;
}

/**
 * Dosyanın tarayıcıdan erişileceği adres.
 *
 * Müşteri tasarım dosyaları herkese açık olmamalı; her iki sürücüde de
 * yetki kontrolü yapan /api/dosya rotasından servis edilir. Şablon ve ürün
 * görseli gibi herkese açık içerikler S3'te doğrudan CDN adresini kullanır.
 */
export function fileUrl(key: string, options?: { isPublic?: boolean }): string {
  const publicBase = process.env.S3_PUBLIC_BASE_URL;

  if (options?.isPublic && storageDriver() === "s3" && publicBase) {
    return `${publicBase.replace(/\/$/, "")}/${key}`;
  }

  return `/api/dosya/${key}`;
}

/** S3'te özel dosya için süreli indirme bağlantısı (yönetim indirmeleri) */
export async function createDownloadUrl(key: string, expiresInSeconds = 900) {
  if (storageDriver() !== "s3") return fileUrl(key);
  const command = new GetObjectCommand({ Bucket: bucket(), Key: key });
  return getSignedUrl(getS3(), command, { expiresIn: expiresInSeconds });
}
