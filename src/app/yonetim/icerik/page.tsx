import { prisma } from "@/lib/prisma";
import { ContentManager } from "./_components/content-manager";

export const metadata = { title: "İçerik" };

export default async function ContentPage() {
  const [faqs, pages, files] = await Promise.all([
    prisma.faq.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.sitePage.findMany({
      orderBy: [{ group: "asc" }, { sortOrder: "asc" }, { title: "asc" }],
    }),
    prisma.downloadableFile.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">İçerik</h1>
        <p className="text-ink-muted mt-1 max-w-2xl text-sm">
          Sitede görünen sık sorulan sorular, bilgi sayfaları (kurumsal, yardım, yasal) ve
          müşterinin indireceği şablon dosyaları. Boş bırakılan içerik sitede hiç gösterilmez.
        </p>
      </header>

      <ContentManager
        faqs={faqs.map((faq) => ({
          id: faq.id,
          question: faq.question,
          answer: faq.answer,
          category: faq.category,
          isActive: faq.isActive,
          sortOrder: faq.sortOrder,
        }))}
        pages={pages.map((page) => ({
          id: page.id,
          slug: page.slug,
          title: page.title,
          content: page.content,
          isActive: page.isActive,
          description: page.description,
          group: page.group,
          sortOrder: page.sortOrder,
          showInMenu: page.showInMenu,
        }))}
        files={files.map((file) => ({
          id: file.id,
          kind: file.kind,
          title: file.title,
          description: file.description,
          fileUrl: file.fileUrl,
          fileFormat: file.fileFormat,
          sizeLabel: file.sizeLabel,
          previewUrl: file.previewUrl,
          isActive: file.isActive,
          sortOrder: file.sortOrder,
        }))}
      />
    </div>
  );
}
