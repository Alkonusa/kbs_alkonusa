import { redirect } from "next/navigation";
import { getRole, ROLE_HOME } from "@/lib/role";

export default async function Home() {
  const role = await getRole();
  redirect(role ? ROLE_HOME[role] : "/login");
}
