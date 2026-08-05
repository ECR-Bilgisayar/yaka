"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ProductKind, HookType } from "@/generated/prisma/enums";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

/** Boş metni null'a çevirir — form alanları boş string gönderiyor */
const optionalText = z
  .string()
  .transform((value) => value.trim())
  .transform((value) => (value.length === 0 ? null : value));

/** Ölçüler formda ürün tipinin doğal biriminde girilir, mm olarak saklanır */
const measure = z
  .string()
  .transform((value) => value.trim().replace(",", "."))
  .transform((value) => (value.length === 0 ? null : Number(value)))
  .refine((value) => value === null || (Number.isFinite(value) && value > 0), {
    message: "Ölçü pozitif bir sayı olmalı.",
  });

const productSchema = z.object({
  name: z.string().min(2, "Ürün adı girin."),
  slug: z
    .string()
    .min(2, "Adres (slug) girin.")
    .regex(/^[a-z0-9-]+$/, "Adres sadece küçük harf, rakam ve tire içerebilir."),
  kind: z.enum(ProductKind),
  hookType: z.union([z.enum(HookType), z.literal("")]).transform((v) => (v === "" ? null : v)),
  /** Yaka ipinde boy (cm), kartta genişlik (mm) */
  sizePrimary: measure,
  /** Sadece kartta: yükseklik (mm) */
  sizeSecondary: measure,
  summary: optionalText,
  description: optionalText,
  minQuantity: z.coerce.number().int().min(1, "Minimum adet en az 1 olmalı."),
  quantityStep: z.coerce.number().int().min(1, "Adet artışı en az 1 olmalı."),
  sortOrder: z.coerce.number().int(),
  isActive: z.coerce.boolean(),
  optionIds: z.array(z.string()),
  optionalOptionIds: z.array(z.string()),
});

/** Formdaki ölçüyü mm'ye çevirir: yaka ipi cm girilir, kart mm girilir */
function toMillimeters(kind: ProductKind, value: number | null) {
  if (value === null) return null;
  return kind === "LANYARD" ? value * 10 : value;
}

function parseForm(formData: FormData) {
  return productSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    kind: formData.get("kind"),
    hookType: formData.get("hookType") ?? "",
    sizePrimary: formData.get("sizePrimary") ?? "",
    sizeSecondary: formData.get("sizeSecondary") ?? "",
    summary: formData.get("summary") ?? "",
    description: formData.get("description") ?? "",
    minQuantity: formData.get("minQuantity"),
    quantityStep: formData.get("quantityStep"),
    sortOrder: formData.get("sortOrder") ?? 0,
    isActive: formData.get("isActive") === "on",
    optionIds: formData.getAll("optionIds").map(String),
    optionalOptionIds: formData.getAll("optionalOptionIds").map(String),
  });
}

export type ProductFormState = { error?: string; success?: string };

export async function saveProduct(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const admin = await requireAdmin();
  if (!admin) return { error: "Yönetici yetkisi gerekiyor." };

  const parsed = parseForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const id = formData.get("id");
  const data = parsed.data;

  const clash = await prisma.product.findUnique({
    where: { slug: data.slug },
    select: { id: true },
  });
  if (clash && clash.id !== id) {
    return { error: "Bu adres (slug) başka bir üründe kullanılıyor." };
  }

  const fields = {
    name: data.name,
    slug: data.slug,
    kind: data.kind,
    hookType: data.kind === "LANYARD" ? data.hookType : null,
    printWidthMm: toMillimeters(data.kind, data.sizePrimary),
    printHeightMm: data.kind === "LANYARD" ? null : data.sizeSecondary,
    summary: data.summary,
    description: data.description,
    minQuantity: data.minQuantity,
    quantityStep: data.quantityStep,
    sortOrder: data.sortOrder,
    isActive: data.isActive,
  };

  const productId =
    typeof id === "string" && id.length > 0
      ? (await prisma.product.update({ where: { id }, data: fields })).id
      : (await prisma.product.create({ data: fields })).id;

  // Seçenek bağlarını formdaki seçimle eşitle
  await prisma.productOption.deleteMany({
    where: { productId, optionId: { notIn: data.optionIds.length ? data.optionIds : ["-"] } },
  });

  for (const [index, optionId] of data.optionIds.entries()) {
    await prisma.productOption.upsert({
      where: { productId_optionId: { productId, optionId } },
      update: { sortOrder: index, isRequired: !data.optionalOptionIds.includes(optionId) },
      create: {
        productId,
        optionId,
        sortOrder: index,
        isRequired: !data.optionalOptionIds.includes(optionId),
      },
    });
  }

  revalidatePath("/yonetim/urunler");
  revalidatePath("/yonetim/fiyatlar");
  revalidatePath("/");

  return { success: "Ürün kaydedildi." };
}

/** Yeni ürüne varsayılan fiyat kademeleri açar ki panelde sadece tutar yazılsın */
export async function createDefaultTiers(productId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const bounds: Array<[number, number | null]> = [
    [50, 100],
    [101, 250],
    [251, 500],
    [501, 1000],
    [1001, null],
  ];

  for (const [min, max] of bounds) {
    await prisma.priceTier.upsert({
      where: { productId_minQuantity: { productId, minQuantity: min } },
      update: {},
      create: {
        productId,
        minQuantity: min,
        maxQuantity: max,
        unitPrice: 0,
        requiresQuote: true,
      },
    });
  }

  revalidatePath("/yonetim/fiyatlar");
  revalidatePath(`/yonetim/urunler/${productId}`);
  return { ok: true };
}

export async function deleteProduct(productId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const orderCount = await prisma.orderItem.count({ where: { productId } });
  if (orderCount > 0) {
    return {
      ok: false,
      error:
        "Bu ürünle verilmiş siparişler var, silinemez. Ürünü pasife alarak satıştan kaldırabilirsiniz.",
    };
  }

  await prisma.product.delete({ where: { id: productId } });

  revalidatePath("/yonetim/urunler");
  revalidatePath("/yonetim/fiyatlar");
  revalidatePath("/");
  return { ok: true };
}

const tierSchema = z.object({
  productId: z.string().min(1),
  minQuantity: z.coerce.number().int().min(1),
  maxQuantity: z.union([z.coerce.number().int().min(1), z.null()]),
});

export async function addPriceTier(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = tierSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Kademe sınırları geçersiz." };

  const { productId, minQuantity, maxQuantity } = parsed.data;
  if (maxQuantity !== null && maxQuantity < minQuantity) {
    return { ok: false, error: "Üst sınır alt sınırdan küçük olamaz." };
  }

  const exists = await prisma.priceTier.findUnique({
    where: { productId_minQuantity: { productId, minQuantity } },
    select: { id: true },
  });
  if (exists) return { ok: false, error: "Bu alt sınırla bir kademe zaten var." };

  await prisma.priceTier.create({
    data: { productId, minQuantity, maxQuantity, unitPrice: 0, requiresQuote: true },
  });

  revalidatePath("/yonetim/fiyatlar");
  return { ok: true };
}

export async function deletePriceTier(tierId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.priceTier.delete({ where: { id: tierId } });
  revalidatePath("/yonetim/fiyatlar");
  return { ok: true };
}
