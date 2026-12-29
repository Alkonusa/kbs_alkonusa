import { prisma } from "@/lib/db";
import { ROLES, type Role } from "@/lib/role";
import { Messages } from "../components";
import LoginForm, { type DemoAccount } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const accounts = await prisma.cashFlowAccount.findMany({
    where: { active: true },
    orderBy: { role: "asc" },
  }).catch(() => []);
  const demos: DemoAccount[] = accounts
    .filter((a) => (ROLES as readonly string[]).includes(a.role))
    .map((a) => ({ name: a.name, username: a.username, role: a.role as Role }));

  return (
    <section>
      <Messages error={error} />
      <LoginForm demos={demos} next={next} />
    </section>
  );
}
