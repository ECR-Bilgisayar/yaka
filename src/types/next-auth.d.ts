import type { DefaultSession } from "next-auth";
import type { UserRole, AccountType } from "@/generated/prisma/enums";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: UserRole;
      accountType: AccountType;
    } & DefaultSession["user"];
  }

  interface User {
    role: UserRole;
    accountType: AccountType;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
    accountType: AccountType;
  }
}
