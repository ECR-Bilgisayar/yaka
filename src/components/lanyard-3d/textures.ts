import * as THREE from "three";

/**
 * 3B modeldeki baskılar canvas'ta üretiliyor.
 *
 * public/site-logo.png (sitenin logosu) varsa logo kullanılır; yoksa aynı yerlere yazı çizilir ve
 * model yine düzgün görünür. Logo sonradan eklendiğinde dosya yüklenir
 * yüklenmez doku yeniden çizilip güncelleniyor.
 */

export const BRAND_TEXT = "YAKA İPİ";

const INK = "#1a2e35";
const PAPER = "#f7f5f1";
const MUTED = "#7c8d93";
const LINE = "#d8d2c7";

/**
 * Basılı ürünlerde sitenin kiremit turuncusu değil logonun kendi kırmızısı
 * kullanılıyor: kart ve şerit markanın parçası, yan yana iki farklı kırmızı
 * hata gibi görünür.
 */
const LOGO_RED = "#d8232f";

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Logoyu verilen kutuya oranını bozmadan sığdırır */
function drawContain(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.min(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

// ------------------------------------------------------------------- şerit

const STRAP_W = 1024;
const STRAP_H = 128;

/**
 * Şerit deseni tuvalin tamamını bir birim olarak kullanır.
 * Logo çok geniş (yaklaşık 3.75:1) olduğu için iki birime sığmıyordu;
 * tekrar sayısı doku ölçeğiyle ayarlanıyor.
 */
export function drawStrap(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) {
  ctx.clearRect(0, 0, STRAP_W, STRAP_H);

  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, STRAP_W, STRAP_H);

  // Kenar çizgileri — dokuma şerit hissi
  ctx.fillStyle = LOGO_RED;
  ctx.fillRect(0, 0, STRAP_W, 5);
  ctx.fillRect(0, STRAP_H - 5, STRAP_W, 5);

  ctx.textBaseline = "middle";
  let cursor = 44;

  if (logo) {
    // Koyu şeritte logonun okunması için açık zeminli künye
    const chipH = 92;
    const chipW = 330;
    const chipY = (STRAP_H - chipH) / 2;

    ctx.fillStyle = PAPER;
    roundRect(ctx, cursor, chipY, chipW, chipH, 12);
    ctx.fill();

    drawContain(ctx, logo, cursor + 16, chipY + 14, chipW - 32, chipH - 28);
    cursor += chipW + 46;
  } else {
    ctx.fillStyle = PAPER;
    ctx.font = "700 58px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText("Yİ", cursor, STRAP_H / 2);
    cursor += 110;
  }

  ctx.fillStyle = PAPER;
  ctx.font = "600 42px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(BRAND_TEXT, cursor, STRAP_H / 2 + 1);

  // Birimleri ayıran nokta
  ctx.fillStyle = LOGO_RED;
  ctx.beginPath();
  ctx.arc(STRAP_W - 34, STRAP_H / 2, 8, 0, Math.PI * 2);
  ctx.fill();
}

// -------------------------------------------------------------- yaka kartı

const CARD_W = 440;
const CARD_H = 616; // 100 × 140 mm oranı

export function drawCard(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) {
  ctx.clearRect(0, 0, CARD_W, CARD_H);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Askı deliği
  ctx.fillStyle = "#e3e6e7";
  roundRect(ctx, CARD_W / 2 - 52, 26, 104, 20, 10);
  ctx.fill();

  // Üstte logo alanı — geniş kilit olduğu için karta neredeyse tam genişlikte oturur
  if (logo) {
    drawContain(ctx, logo, 36, 62, CARD_W - 72, 96);
  } else {
    ctx.fillStyle = INK;
    ctx.font = "700 40px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Yaka İpi", CARD_W / 2, 107);
    ctx.textAlign = "left";
  }

  // Fotoğraf alanı — şablon
  const photoX = 92;
  const photoY = 172;
  const photoW = CARD_W - 184;
  const photoH = 240;

  ctx.fillStyle = "#eef0f1";
  roundRect(ctx, photoX, photoY, photoW, photoH, 12);
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Basit portre silueti
  ctx.fillStyle = "#c9d0d3";
  ctx.beginPath();
  ctx.arc(CARD_W / 2, photoY + 96, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(CARD_W / 2, photoY + 226, 82, 66, 0, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = MUTED;
  ctx.font = "500 20px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText("FOTOĞRAF", CARD_W / 2, photoY + photoH + 34);

  // Ad soyad ve unvan şablonu
  ctx.fillStyle = INK;
  ctx.font = "700 40px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("ADINIZ SOYADINIZ", CARD_W / 2, 492);

  ctx.fillStyle = MUTED;
  ctx.font = "400 26px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("Unvan", CARD_W / 2, 530);

  ctx.textAlign = "left";

  // Alt şerit
  ctx.fillStyle = LOGO_RED;
  ctx.fillRect(0, CARD_H - 22, CARD_W, 22);
}

// ------------------------------------------------------------------ kurulum

function makeTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, null);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createStrapTexture() {
  const texture = makeTexture(STRAP_W, STRAP_H, drawStrap);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  // Baskı okunaklı kalsın diye ip boyunca 3 kez tekrarlanıyor
  texture.repeat.set(3, 1);
  return texture;
}

export function createCardTexture() {
  return makeTexture(CARD_W, CARD_H, drawCard);
}

/** Logo yüklenince ilgili dokuyu yeniden çizer */
export function redraw(
  texture: THREE.CanvasTexture,
  draw: (ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) => void,
  logo: HTMLImageElement,
) {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  draw(ctx, logo);
  texture.needsUpdate = true;
}
