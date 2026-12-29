import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { hashToken, verifyPassword } from "./password";

export { SESSION_COOKIE } from "./auth-cookie";
import { SESSION_COOKIE } from "./auth-cookie";
const SESSION_DAYS = 30;

export type CurrentAccount = {
  id: string;
  name: string;
  username: string;
  role: string;
};

/** Verifikasi username+password akun aktif. Mengembalikan akun atau null. */
export async function authenticate(username: string, password: string): Promise<CurrentAccount | null> {
  const account = await prisma.cashFlowAccount.findUnique({
    where: { username: username.trim().toLowerCase() },
  });
  if (!account || !account.active) return null;
  if (!(await verifyPassword(password, account.passwordHash))) return null;
  return { id: account.id, name: account.name, username: account.username, role: account.role };
}

/** Buat sesi baru dan set cookie httpOnly. */
export async function createSession(accountId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await prisma.cashFlowSession.create({
    data: {
      accountId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** Akun dari cookie sesi, atau null bila belum login / kedaluwarsa / dinonaktifkan. */
export async function getCurrentAccount(): Promise<CurrentAccount | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.cashFlowSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { account: true },
  });
  if (!session || session.expiresAt < new Date() || !session.account.active) return null;
  const a = session.account;
  return { id: a.id, name: a.name, username: a.username, role: a.role };
}

export async function destroySession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.cashFlowSession.deleteMany({ where: { tokenHash: hashToken(token) } }).catch(() => undefined);
  }
  (await cookies()).delete(SESSION_COOKIE);
}
