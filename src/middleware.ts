import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "./lib/auth-cookie";

// Pagar kasar di edge: tanpa cookie sesi → /login. Validasi penuh (kedaluwarsa,
// akun aktif, role) tetap di server component & server actions.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const headersToAdd = { "x-pathname": pathname };
  if (pathname.startsWith("/login")) return NextResponse.next({ request: { headers: new Headers(req.headers) } });
  if (req.cookies.get(SESSION_COOKIE)?.value) {
    const nextHeaders = new Headers(req.headers);
    nextHeaders.set("x-pathname", pathname);
    return NextResponse.next({ request: { headers: nextHeaders } });
  }
  void headersToAdd;
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/rekap/export|api/realisasi/export/bkk).*)"],
};
