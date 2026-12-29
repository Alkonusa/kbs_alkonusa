"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { authenticate, createSession, destroySession } from "@/lib/auth";
import { ROLE_HOME, type Role } from "@/lib/role";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi.").max(64),
  password: z.string().min(1, "Password wajib diisi.").max(128),
});

/** Hanya path internal yang aman untuk tujuan redirect setelah login. */
function safeNext(raw: string): string | null {
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw.startsWith("/login")) return null;
  return raw;
}

export async function loginAction(formData: FormData) {
  const next = safeNext(String(formData.get("next") ?? ""));
  const fail = (msg: string) =>
    redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}&error=${encodeURIComponent(msg)}`);
  let parsed: z.infer<typeof loginSchema>;
  try {
    parsed = loginSchema.parse({
      username: String(formData.get("username") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
  } catch (err) {
    if (err instanceof z.ZodError) fail(err.issues[0]?.message ?? "Data tidak valid.");
    throw err;
  }
  const account = await authenticate(parsed.username, parsed.password);
  if (!account) fail("Username atau password salah, atau akun dinonaktifkan.");
  await createSession(account!.id);
  redirect(next ?? ROLE_HOME[account!.role as Role]);
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
