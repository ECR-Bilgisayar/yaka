import nodemailer, { type Transporter } from "nodemailer";

import { loadSettings, readText } from "@/lib/settings";
import { DEFAULT_NOTIFICATION_EMAIL, SITE_NAME, siteUrl } from "@/lib/site";

/**
 * E-posta gönderimi (SMTP).
 *
 * Herhangi bir SMTP sağlayıcısıyla çalışır: şirketin kendi posta sunucusu,
 * Yandex, Google Workspace, Brevo, Resend SMTP… Bilgiler .env'den okunur.
 *
 * SMTP_HOST girilmemiş ama SENDGRID_API_KEY varsa SendGrid'in SMTP'si
 * (smtp.sendgrid.net, kullanıcı "apikey") kullanılır; gönderen adres
 * MAIL_FROM yoksa SENDGRID_FROM_EMAIL / SENDGRID_FROM_NAME'den kurulur.
 *
 * Hiçbiri tanımlı değilse e-posta gönderilmez, sadece sunucu loguna yazılır.
 * Bu bilinçli: e-posta gönderilemedi diye sipariş ya da kayıt akışı
 * yarıda kalmamalı. Gönderim hataları da aynı sebeple yutulup loglanır.
 */

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  password: string;
};

function smtpConfig(): SmtpConfig | null {
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT || 587);
    return {
      host: process.env.SMTP_HOST,
      port,
      // 465 doğrudan TLS; 587 STARTTLS
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      user: process.env.SMTP_USER || null,
      password: process.env.SMTP_PASSWORD ?? "",
    };
  }
  if (process.env.SENDGRID_API_KEY) {
    return {
      host: "smtp.sendgrid.net",
      port: 587,
      secure: false,
      user: "apikey",
      password: process.env.SENDGRID_API_KEY,
    };
  }
  return null;
}

/** Gönderen: MAIL_FROM, yoksa SendGrid'de doğrulanmış gönderen adresi */
function mailFrom(): string | null {
  if (process.env.MAIL_FROM) return process.env.MAIL_FROM;
  const email = process.env.SENDGRID_FROM_EMAIL;
  if (!email) return null;
  const name = process.env.SENDGRID_FROM_NAME || SITE_NAME;
  return `${name.replace(/["<>]/g, "")} <${email}>`;
}

export function isMailConfigured() {
  return Boolean(smtpConfig() && mailFrom());
}

let transporter: Transporter | null = null;

function getTransport(): Transporter {
  if (!transporter) {
    const config = smtpConfig();
    transporter = nodemailer.createTransport({
      host: config?.host,
      port: config?.port,
      secure: config?.secure,
      auth: config?.user ? { user: config.user, pass: config.password } : undefined,
    });
  }
  return transporter;
}

export type MailMessage = {
  to: string | string[];
  subject: string;
  /** Gövde paragrafları — düz metin; HTML'e güvenli biçimde çevrilir */
  paragraphs: string[];
  /** Tek bir eylem butonu */
  action?: { label: string; href: string };
  /** Tablo halinde gösterilecek satırlar (sipariş özeti gibi) */
  rows?: Array<[string, string]>;
  replyTo?: string;
  /**
   * Ticari/hatırlatma iletilerinde ret bağlantısı: footer'a eklenir ve
   * e-posta istemcilerinin "abonelikten çık" düğmesi için List-Unsubscribe
   * başlıkları yazılır. `oneClickUrl` RFC 8058 tek tık (POST) adresidir.
   */
  unsubscribe?: { pageUrl: string; oneClickUrl: string };
  /** Dosya ekleri (ör. onaylanan sözleşme) */
  attachments?: Array<{ filename: string; content: string | Buffer; contentType: string }>;
};

export async function sendMail(message: MailMessage): Promise<boolean> {
  const recipients = (Array.isArray(message.to) ? message.to : [message.to])
    .map((address) => address.trim())
    .filter(Boolean);
  if (recipients.length === 0) return false;

  if (!isMailConfigured()) {
    console.info(
      `[mail] SMTP tanımlı değil, gönderilmedi → ${recipients.join(", ")}: ${message.subject}`,
    );
    return false;
  }

  try {
    await getTransport().sendMail({
      from: mailFrom() ?? undefined,
      to: recipients,
      replyTo: message.replyTo,
      subject: `${message.subject} · ${SITE_NAME}`,
      text: renderText(message),
      html: renderHtml(message),
      attachments: message.attachments,
      ...(message.unsubscribe
        ? {
            headers: {
              "List-Unsubscribe": `<${absolute(message.unsubscribe.oneClickUrl)}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }
        : {}),
    });
    return true;
  } catch (error) {
    console.error(`[mail] gönderilemedi → ${recipients.join(", ")}: ${message.subject}`, error);
    return false;
  }
}

/** Panelde girilen bildirim adres(ler)ine gönderir (Ayarlar › Bildirimler) */
export async function sendAdminMail(message: Omit<MailMessage, "to">): Promise<boolean> {
  const settings = await loadSettings(["notification_email"]);
  // Boş değerler de atlanır: hiçbiri girilmemişse bildirim varsayılan şirket adresine gider
  const configured =
    readText(settings, "notification_email") || process.env.MAIL_ADMIN_TO || DEFAULT_NOTIFICATION_EMAIL;
  const to = configured.split(/[,;\s]+/).filter((address) => address.includes("@"));
  if (to.length === 0) {
    console.info(`[mail] bildirim adresi yok, gönderilmedi: ${message.subject}`);
    return false;
  }
  return sendMail({ ...message, to });
}

// ------------------------------------------------------------------ şablon

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function absolute(href: string) {
  return /^https?:\/\//.test(href) ? href : siteUrl(href);
}

function renderText(message: MailMessage) {
  const parts = [...message.paragraphs];
  if (message.rows?.length) {
    parts.push(message.rows.map(([label, value]) => `${label}: ${value}`).join("\n"));
  }
  if (message.action) parts.push(`${message.action.label}: ${absolute(message.action.href)}`);
  parts.push(`—\n${SITE_NAME}\n${siteUrl("/")}`);
  if (message.unsubscribe) {
    parts.push(`Bu hatırlatmaları almak istemiyorsanız: ${absolute(message.unsubscribe.pageUrl)}`);
  }
  return parts.join("\n\n");
}

/**
 * E-posta istemcileri için tablo tabanlı, satır içi stilli basit şablon.
 * Renkler sitenin paletinden: kağıt zemin, petrol metin, kiremit buton.
 */
function renderHtml(message: MailMessage) {
  const paragraphs = message.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a2e35">${escapeHtml(
          paragraph,
        ).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");

  const rows = message.rows?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:6px 0 18px;border-top:1px solid #d8d2c7">${message.rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid #d8d2c7;font-size:13px;color:#7c8d93">${escapeHtml(
              label,
            )}</td><td style="padding:8px 0;border-bottom:1px solid #d8d2c7;font-size:14px;color:#1a2e35;text-align:right">${escapeHtml(
              value,
            )}</td></tr>`,
        )
        .join("")}</table>`
    : "";

  const action = message.action
    ? `<p style="margin:22px 0 8px"><a href="${escapeHtml(
        absolute(message.action.href),
      )}" style="display:inline-block;background:#e8542f;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-size:15px;font-weight:600">${escapeHtml(
        message.action.label,
      )}</a></p>`
    : "";

  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(
    message.subject,
  )}</title></head>
<body style="margin:0;padding:0;background:#f7f5f1;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#f7f5f1"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#fffdfa;border:1px solid #d8d2c7;border-radius:6px">
<tr><td style="padding:22px 26px;border-bottom:1px solid #d8d2c7;font-size:18px;font-weight:700;color:#1a2e35">Logolu Yaka <span style="color:#e8542f">İpi</span></td></tr>
<tr><td style="padding:24px 26px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#1a2e35">${escapeHtml(message.subject)}</h1>
${paragraphs}${rows}${action}
</td></tr>
<tr><td style="padding:16px 26px;border-top:1px solid #d8d2c7;font-size:12px;color:#7c8d93">${escapeHtml(
    SITE_NAME,
  )} · <a href="${escapeHtml(siteUrl("/"))}" style="color:#7c8d93">${escapeHtml(
    siteUrl("/")
      .replace(/^https?:\/\//, "")
      .replace(/\/$/, ""),
  )}</a>${
    message.unsubscribe
      ? `<br><a href="${escapeHtml(absolute(message.unsubscribe.pageUrl))}" style="color:#7c8d93">Bu hatırlatmaları almak istemiyorum</a>`
      : ""
  }</td></tr>
</table></td></tr></table></body></html>`;
}
