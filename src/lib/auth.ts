import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

// Pre-computed dummy hash for constant-time comparison when user doesn't exist.
// Prevents timing attacks that reveal whether an email is registered.
const DUMMY_HASH = "$2b$12$LJ3m4ys3Lf3Y5v6N.qJ8/.7pFj5Q8K3v6H2m4kL9Y5v6N.qJ8/.K";

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },

  pages: {
    signIn: "/login",
  },

  providers: [
    Credentials({
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials) {
        try {
          const email = credentials?.email;
          const password = credentials?.password;

          if (typeof email !== "string" || typeof password !== "string") {
            return null;
          }

          const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() },
          });

          // Constant-time: always run bcrypt.compare even if user doesn't exist
          // to prevent timing-based user enumeration attacks.
          const hashToCompare = user?.passwordHash ?? DUMMY_HASH;
          const isValid = await bcrypt.compare(password, hashToCompare);
          if (!isValid || !user) {
            return null;
          }

          return {
            id: user.id,
            email: user.email,
            name: user.displayName,
          };
        } catch (error) {
          logger.error({ err: error }, "Authorize error");
          return null;
        }
      },
    }),
  ],

  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.id === "string") {
        session.user.id = token.id;
      }
      return session;
    },
  },
});
