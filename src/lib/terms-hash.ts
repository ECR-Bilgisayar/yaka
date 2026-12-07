import { createHash } from "node:crypto";

/** Sözleşme arşivinin veritabanısız parçaları (bkz. terms.ts) */

export type Seller = {
  name: string;
  taxOffice: string | null;
  taxNumber: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
};

/** Aynı metin + satıcı bilgisi aynı arşiv kaydına düşer */
export function termsHash(input: {
  title: string;
  content: string;
  seller: Seller;
}) {
  return createHash("sha256")
    .update(JSON.stringify([input.title, input.content, input.seller]))
    .digest("hex");
}
