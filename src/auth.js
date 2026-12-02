import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import crypto from "node:crypto";
import { Buffer } from "node:buffer";
import { readDatabase, writeDatabase } from "./app/api/_lib/db.js";

const ITERATIONS = 310000;
const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
const SESSION_REFRESH_WINDOW = 24 * 60 * 60 * 1000;

function hashPassword(password, salt) {
  return crypto
    .pbkdf2Sync(password, Buffer.from(salt, "hex"), ITERATIONS, 32, "sha256")
    .toString("hex");
}

function passwordsMatch(left, right) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  return (
    leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE,
  },
  jwt: {
    maxAge: SESSION_MAX_AGE,
  },
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (
          typeof credentials?.email !== "string" ||
          typeof credentials?.password !== "string"
        ) {
          return null;
        }

        const database = await readDatabase();
        const account = database.accounts?.find(
          (candidate) =>
            candidate.email === credentials.email.trim().toLowerCase(),
        );
        if (
          !account ||
          !passwordsMatch(
            account.passwordHash,
            hashPassword(credentials.password, account.passwordSalt),
          )
        ) {
          return null;
        }

        return {
          id: account.userId,
          name: account.displayName,
          email: account.email,
        };
      },
    }),
  ],
  callbacks: {
    authorized({ auth, request }) {
      if (!auth?.user) {
        const signInUrl = new URL("/signin", request.nextUrl);
        signInUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
        return Response.redirect(signInUrl);
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
      }
      if (typeof token.userId !== "string") {
        return token;
      }

      const database = await readDatabase();
      database.sessions ??= [];
      const now = new Date();
      const nowIso = now.toISOString();
      if (typeof token.sessionId !== "string") {
        token.sessionId = crypto.randomUUID();
        database.sessions = database.sessions.filter(
          (session) => Date.parse(session.expiresAt) > now.getTime(),
        );
        database.sessions.push({
          sessionId: token.sessionId,
          userId: token.userId,
          createdAt: nowIso,
          lastActiveAt: nowIso,
          expiresAt: new Date(
            now.getTime() + SESSION_MAX_AGE * 1000,
          ).toISOString(),
        });
        await writeDatabase(database);
        return token;
      }

      const activeSession = database.sessions.find(
        (session) => session.sessionId === token.sessionId,
      );
      if (!activeSession) {
        delete token.userId;
        delete token.sessionId;
        return token;
      }

      const expiresAt = Date.parse(activeSession.expiresAt);
      if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
        database.sessions = database.sessions.filter(
          (session) => session.sessionId !== token.sessionId,
        );
        await writeDatabase(database);
        delete token.userId;
        delete token.sessionId;
        return token;
      }

      if (expiresAt - now.getTime() < SESSION_REFRESH_WINDOW) {
        activeSession.lastActiveAt = nowIso;
        activeSession.expiresAt = new Date(
          now.getTime() + SESSION_MAX_AGE * 1000,
        ).toISOString();
        await writeDatabase(database);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.userId;
        const database = await readDatabase();
        const account = database.accounts?.find(
          (candidate) => candidate.userId === token.userId,
        );
        session.user.role = account?.role === "admin" ? "admin" : "user";
      }
      return session;
    },
  },
  events: {
    async signOut({ token }) {
      if (typeof token?.sessionId !== "string") {
        return;
      }

      const database = await readDatabase();
      database.sessions = (database.sessions ?? []).filter(
        (session) => session.sessionId !== token.sessionId,
      );
      await writeDatabase(database);
    },
  },
  pages: {
    signIn: "/signin",
  },
});
