"use client";

/**
 * PDF'in ilk sayfasını tarayıcıda PNG'ye render eder.
 *
 * Baskıya hazır dosyaların çoğu PDF olarak geliyor; bu olmadan konfigüratör
 * "önizlenemiyor" diyip gerçek tasarımı hiç göstermiyordu. Sunucuya ek bir
 * dönüştürme yükü bindirmemek için render tamamen istemcide (pdfjs-dist)
 * yapılıyor — orijinal PDF, siparişe eklenen dosya olarak değişmeden kalıyor,
 * sadece görsel önizleme için ayrı bir PNG üretiliyor.
 */
export async function renderPdfFirstPageToDataUrl(
  fileUrl: string,
  maxWidth = 900,
): Promise<string | null> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();

    // /api/dosya route Range isteklerini desteklemiyor; pdfjs'in bunu algılamak
    // için attığı ilk (iptal edilen) istek konsolda gereksiz hataya yol açıyordu
    const doc = await pdfjs.getDocument({
      url: fileUrl,
      disableRange: true,
      disableStream: true,
    }).promise;
    const page = await doc.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const scale = maxWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Şeffaf PDF'ler siyah zeminde bastırılmasın diye önce beyaz dolduruluyor
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const task = page.render({ canvasContext: ctx, canvas, viewport });

    // Sekme arka plandayken bazı tarayıcılar rAF tabanlı çizimi geciktiriyor;
    // önizleme sonsuza dek "yükleniyor" kalmasın diye bir üst sınır konuyor.
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000));
    const rendered = await Promise.race([task.promise.then(() => canvas.toDataURL("image/png")), timeout]);

    if (rendered === null) {
      task.cancel();
      return null;
    }
    return rendered;
  } catch (error) {
    console.error("PDF önizlemesi oluşturulamadı:", error);
    return null;
  }
}
