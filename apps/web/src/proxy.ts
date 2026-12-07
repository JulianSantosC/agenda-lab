import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const session = request.cookies.get("agenda_lab_session");
  if (!session) return NextResponse.redirect(new URL("/", request.url));

  const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
  const destination = new URL("/privacy/accept", request.url);
  destination.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  try {
    const result = await fetch(api + "/me/aceptaciones-politica", {
      headers: { cookie: "agenda_lab_session=" + encodeURIComponent(session.value) },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (result.status === 401) return NextResponse.redirect(new URL("/", request.url));
    if (result.ok && (await result.json()).accepted === true) return NextResponse.next();
  } catch {
    // The acceptance page can retry once the API is available.
  }
  return NextResponse.redirect(destination);
}

export const config = {
  matcher: ["/catalog/:path*", "/reservations/:path*", "/notifications/:path*", "/reviews/:path*"],
};
