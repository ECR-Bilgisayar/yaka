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

/**
 * Dosyayı /api/yukle rotasına gönderir. Sunucu tarafı S3 varsa oraya,
 * yoksa yerel diske yazar — çağıran taraf hangisi olduğunu bilmek zorunda değil.
 */
export function FileUpload({
  kind = "DESIGN",
  accept,
  label = "Dosya seç",
  onUploaded,
  className,
}: {
  kind?: "DESIGN" | "TEMPLATE" | "SAMPLE" | "PROOF" | "RECEIPT" | "OTHER";
  accept?: string;
  label?: string;
  onUploaded: (file: UploadedFile) => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setUploading(true);
    try {
      const body = new FormData();
      body.append("dosya", file);
      body.append("tur", kind);

      const response = await fetch("/api/yukle", { method: "POST", body });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Dosya yüklenemedi.");
        return;
      }

      onUploaded(result as UploadedFile);
    } catch {
      setError("Bağlantı hatası. Tekrar deneyin.");
    } finally {
      setUploading(false);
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
        {uploading ? "Yükleniyor…" : label}
      </button>
      {error && <p className="text-flame-600 mt-1.5 text-sm">{error}</p>}
    </div>
  );
}
