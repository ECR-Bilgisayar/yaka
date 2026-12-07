import type { BodyBlock } from "@/lib/landing";

/** Açılış sayfası gövdesi — düz metinden üretilen bloklar, HTML yok */
export function RichText({ blocks }: { blocks: BodyBlock[] }) {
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
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={index} className="text-ink-soft leading-relaxed whitespace-pre-line">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
