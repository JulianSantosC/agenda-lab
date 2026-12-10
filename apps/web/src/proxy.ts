import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const session = request.cookies.get("agenda_lab_session");
  if (!session) return NextResponse.redirect(new URL("/", request.url));

  const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
  const destination = new URL("/privacy/accept", request.url);
  destination.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  try {
    const options = {
      headers: { cookie: "agenda_lab_session=" + encodeURIComponent(session.value) },
      cache: "no-store" as const,
      signal: AbortSignal.timeout(8000),
    };
    const result = await fetch(api + "/me/aceptaciones-politica", {
      ...options,
    });
    if (result.status === 401) return NextResponse.redirect(new URL("/", request.url));
    if (result.ok && (await result.json()).accepted === true) {
      const path = request.nextUrl.pathname;
      if (["/reviews/waitlists", "/schedules", "/attendance", "/blocks"].includes(path) || path.startsWith("/reports")) {
        const profile = await fetch(api + "/auth/me", { ...options, signal: AbortSignal.timeout(3000) });
        if (profile.status === 401) return NextResponse.redirect(new URL("/", request.url));
        if (!profile.ok) return NextResponse.redirect(destination);
        const { role } = await profile.json();
        if (role !== "laboratory_admin") return NextResponse.redirect(new URL(role === "instructor" ? "/reviews" : "/catalog", request.url));
        return NextResponse.next();
      }
      if (["/catalog", "/practices", "/agenda", "/laboratory-settings", "/activities"].includes(path)) {
        const profile = await fetch(api + "/auth/me", { ...options, signal: AbortSignal.timeout(3000) }).catch(() => undefined);
        const role = profile?.ok ? (await profile.json().catch(() => null))?.role : undefined;
        const staffPage = path === "/agenda" || path === "/laboratory-settings" || path === "/activities";
        if (role === "laboratory_admin" && !staffPage) return NextResponse.redirect(new URL("/agenda", request.url));
        if ((role === "student" && path !== "/catalog") || (role === "instructor" && staffPage)) {
          return NextResponse.redirect(new URL("/catalog", request.url));
        }
      }
      return NextResponse.next();
    }
  } catch {
    // The acceptance page can retry once the API is available.
  }
  return NextResponse.redirect(destination);
}

export const config = {
  matcher: ["/profile", "/catalog/:path*", "/reservations/:path*", "/practices/:path*", "/notifications/:path*", "/reviews/:path*", "/agenda/:path*", "/laboratory-settings/:path*", "/activities/:path*", "/schedules/:path*", "/attendance/:path*", "/blocks/:path*", "/reports/:path*"],
};
