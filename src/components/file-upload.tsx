"use client";

import { useRef, useState } from "react";

export type UploadedFile = {
  id: string;
  url: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  widthPx: number | null;
  heightPx: number | null;
  dpi: number | null;
  isValid: boolean | null;
};

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

type UploadKindName = "DESIGN" | "TEMPLATE" | "SAMPLE" | "PROOF" | "RECEIPT" | "OTHER" | "INVOICE";

class UploadError extends Error {}

/** JSON yanıtı okur; barındırma katmanının HTML hata sayfasında anlamlı mesaj verir */
async function readJson(response: Response) {
  try {
    return await response.json();
  } catch {
    if (response.status === 413) {
      throw new UploadError("Dosya sunucunun kabul ettiği boyutu aşıyor.");
    }
    throw new UploadError("Sunucudan beklenmeyen yanıt geldi. Tekrar deneyin.");
  }
}

/** XHR ile PUT — fetch yükleme ilerlemesi vermiyor */
function putWithProgress(
  url: string,
  file: File,
  onProgress: (ratio: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    // CORS ya da ağ hatası: çağıran taraf sunucu üzerinden yüklemeye düşer
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}

async function uploadThroughServer(file: File, kind: UploadKindName): Promise<UploadedFile> {
  const body = new FormData();
  body.append("dosya", file);
  body.append("tur", kind);
  const response = await fetch("/api/yukle", { method: "POST", body });
  const result = await readJson(response);
  if (!response.ok) throw new UploadError(result.error ?? "Dosya yüklenemedi.");
  return result as UploadedFile;
}

/**
 * Dosyayı yükler.
 *
 * Depolama S3 ise dosya tarayıcıdan doğrudan S3'e gider (imza → PUT →
 * tamamla); büyük baskı dosyaları uygulama sunucusunun istek sınırına
 * takılmaz ve ilerleme gösterilir. S3 yoksa ya da doğrudan yükleme başarısız
 * olursa (ör. bucket CORS ayarı eksik) sunucu üzerinden yüklemeye düşülür.
 */
export async function uploadFile(
  file: File,
  kind: UploadKindName,
  onProgress: (ratio: number) => void = () => {},
): Promise<UploadedFile> {
  const meta = { fileName: file.name, mimeType: file.type, sizeBytes: file.size, kind };

  const signResponse = await fetch("/api/yukle/imza", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(meta),
  });
  const sign = await readJson(signResponse);
  if (!signResponse.ok) throw new UploadError(sign.error ?? "Dosya yüklenemedi.");

  if (sign.mode === "direct") {
    const stored = await putWithProgress(sign.uploadUrl, file, onProgress);
    if (stored) {
      const doneResponse = await fetch("/api/yukle/tamamla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...meta, key: sign.key, ticket: sign.ticket }),
      });
      const done = await readJson(doneResponse);
      if (!doneResponse.ok) throw new UploadError(done.error ?? "Dosya yüklenemedi.");
      return done as UploadedFile;
    }
    console.warn("[yukle] doğrudan yükleme başarısız, sunucu üzerinden deneniyor");
  }

  return uploadThroughServer(file, kind);
}

export function FileUpload({
  kind = "DESIGN",
  accept,
  label = "Dosya seç",
  onUploaded,
  className,
}: {
  kind?: UploadKindName;
  accept?: string;
  label?: string;
  onUploaded: (file: UploadedFile) => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setUploading(true);
    setProgress(null);
    try {
      onUploaded(await uploadFile(file, kind, setProgress));
    } catch (caught) {
      setError(caught instanceof UploadError ? caught.message : "Bağlantı hatası. Tekrar deneyin.");
    } finally {
      setUploading(false);
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <button
        type="button"
        className="btn btn-ghost"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploading
          ? progress !== null
            ? `Yükleniyor… %${Math.round(progress * 100)}`
            : "Yükleniyor…"
          : label}
      </button>
      {error && <p className="text-flame-600 mt-1.5 text-sm">{error}</p>}
    </div>
  );
}
