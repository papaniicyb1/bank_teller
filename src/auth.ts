import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { UserRole } from "@prisma/client";
import { compare } from "bcryptjs";
import { loginSchema } from "@/lib/auth-validation";
import { env } from "@/lib/env";
import {
  clearLoginFailures,
  isLoginThrottled,
  recordLoginFailure,
  recordLoginAuditEvent,
  getClientIp,
} from "@/lib/auth-throttle";
import { prisma } from "@/lib/prisma";
import { decryptTotpSecret, verifyTotp } from "@/lib/security/totp";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/session-timeout";
import { consumeRecoveryCode } from "@/server/services/recovery-codes";
import { recordSuccessfulLogin } from "@/server/services/login-history";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Email, password and authenticator code",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        otp: { label: "Authenticator or recovery code", type: "text" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password, otp } = parsed.data;
        const clientIp = getClientIp(request);
        if (await isLoginThrottled(email, clientIp)) {
          await recordLoginAuditEvent(email, clientIp, "LOCKED");
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: { customer: { select: { fullName: true } } },
        });
        if (!user || user.status !== "ACTIVE" || !user.otpEnabled || !user.otpSecret) {
          await recordLoginFailure(email, clientIp);
          await recordLoginAuditEvent(email, clientIp, "FAILED");
          return null;
        }

        const passwordValid = await compare(password, user.passwordHash);
        const otpValid = passwordValid && verifyTotp(decryptTotpSecret(user.otpSecret), otp);
        const recoveryCodeValid = passwordValid && !otpValid && await consumeRecoveryCode({
          userId: user.id,
          code: otp,
          userAgent: request.headers.get("user-agent"),
          ip: clientIp,
        });
        if (!otpValid && !recoveryCodeValid) {
          await recordLoginFailure(email, clientIp);
          await recordLoginAuditEvent(email, clientIp, "FAILED");
          return null;
        }

        if (otpValid) {
          await prisma.$transaction((transaction) => recordSuccessfulLogin(transaction, {
            userId: user.id,
            userAgent: request.headers.get("user-agent"),
            ip: clientIp,
          }));
        }
        await clearLoginFailures(email, clientIp);
        return {
          id: user.id,
          name: user.customer?.fullName ?? user.email,
          email: user.email,
          role: user.role,
          authVersion: user.authVersion,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.authVersion = user.authVersion;
      }
      if (!token.sub || typeof token.authVersion !== "number") {
        token.sub = undefined;
        token.role = undefined;
        token.authVersion = undefined;
        return token;
      }
      return prisma.user.findUnique({
        where: { id: token.sub },
        select: { status: true, authVersion: true },
      }).then((activeUser) => {
        if (!activeUser || activeUser.status !== "ACTIVE" || activeUser.authVersion !== token.authVersion) {
          token.sub = undefined;
          token.role = undefined;
          token.authVersion = undefined;
        }
        return token;
      });
    },
    session({ session, token }) {
      if (!session.user || !token.sub || typeof token.authVersion !== "number" || !isUserRole(token.role)) {
        return { ...session, user: { id: "", role: "CUSTOMER" } };
      }
      session.user.id = token.sub;
      session.user.role = token.role;
      return session;
    },
  },
});

function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && Object.values(UserRole).includes(value as UserRole);
}
