import Link from "next/link";
import type { ReactNode } from "react";

import { parseInline, type BodyBlock } from "@/lib/landing";

/** Satır içi biçim: **kalın**, [bağlantı](adres). HTML hiçbir zaman yorumlanmaz. */
export function InlineText({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((segment, index) => {
        if (segment.type === "bold") {
          return (
            <strong key={index} className="text-ink font-semibold">
              {segment.text}
            </strong>
          );
        }
        if (segment.type === "link") {
          const className = "text-flame-600 underline underline-offset-2 hover:text-flame-700";
          return segment.href.startsWith("/") ? (
            <Link key={index} href={segment.href} className={className}>
              {segment.text}
            </Link>
          ) : (
            <a
              key={index}
              href={segment.href}
              className={className}
              {...(segment.href.startsWith("https://")
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
            >
              {segment.text}
            </a>
          );
        }
        return <span key={index}>{segment.text}</span>;
      })}
    </>
  );
}

/**
 * Panelde düz metin olarak yazılan gövde (açılış ve bilgi sayfaları).
 * `renderBlock` verilirse [[blok]] satırları canlı bölümle değiştirilir;
 * bilinmeyen blok hiç gösterilmez.
 */
export function RichText({
  blocks,
  renderBlock,
}: {
  blocks: BodyBlock[];
  renderBlock?: (name: string) => ReactNode;
}) {
  return (
    <div className="space-y-4">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <h2 key={index} className="pt-6 text-2xl first:pt-0">
              {block.text}
            </h2>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={index} className="text-ink-soft space-y-2 leading-relaxed">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex gap-3">
                  <span
                    className="bg-flame-500 mt-2.5 size-1.5 shrink-0 rounded-full"
                    aria-hidden
                  />
                  <span>
                    <InlineText text={item} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "image") {
          return (
            <figure key={index} className="py-2">
              {/* Panelden girilen görsel: boyutu bilinmiyor, next/image yerine düz img */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={block.src}
                alt={block.alt}
                loading="lazy"
                className="border-line w-full rounded-[6px] border"
              />
              {block.alt && (
                <figcaption className="text-ink-muted mt-2 text-sm">{block.alt}</figcaption>
              )}
            </figure>
          );
        }
        if (block.type === "block") {
          const content = renderBlock?.(block.name);
          return content ? <div key={index}>{content}</div> : null;
        }
        return (
          <p key={index} className="text-ink-soft leading-relaxed whitespace-pre-line">
            <InlineText text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
