import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { hitAll, ipFrom } from "@/lib/rate-limit";
import type { UserRole, AccountType } from "@/generated/prisma/enums";

const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

/** Giriş denemesi sınırı aşıldı — loginAction bunu ayrı mesajla gösterir */
export class TooManyAttempts extends CredentialsSignin {
  code = "cok_fazla_deneme";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  // Credentials sağlayıcısı veritabanı oturumuyla çalışmaz; JWT zorunlu.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: {
    signIn: "/giris",
    error: "/giris",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "E-posta", type: "email" },
        password: { label: "Şifre", type: "password" },
      },
      authorize: async (raw, request) => {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        // Sınır burada: giriş adresine (/api/auth/callback/credentials)
        // doğrudan gelen istekler de form işlemini atlayamasın
        const limited = await hitAll([
          ["loginIp", ipFrom(request.headers)],
          ["loginEmail", parsed.data.email],
        ]);
        if (!limited.ok) throw new TooManyAttempts();

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            accountType: true,
            passwordHash: true,
          },
        });

        if (!user?.passwordHash) return null;

        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          accountType: user.accountType,
        };
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        token.id = user.id as string;
        token.role = user.role;
        token.accountType = user.accountType;
      }

      // Kullanıcı kaydı her istekte yeniden okunur (birincil anahtarla, ucuz):
      //   - hesap kapatıldıysa (KVKK) diğer cihazlardaki oturumlar da hemen kapansın,
      //   - yetki panelden değiştirildiyse oturum yenilenmeden yansısın.
      if (token.id) {
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { role: true, accountType: true, deletedAt: true },
        });
        if (!fresh || fresh.deletedAt) return null;
        token.role = fresh.role;
        token.accountType = fresh.accountType;
      }

      return token;
    },
    session: ({ session, token }) => {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as UserRole;
        session.user.accountType = token.accountType as AccountType;
      }
      return session;
    },
  },
});

/** Oturumu zorunlu kılar, yoksa null döner. Sayfa/route içinde yönlendirme çağıran tarafta yapılır. */
export async function getCurrentUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return user;
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}
