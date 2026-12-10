import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignInCard } from "../../sign-in/sign-in-card";
import { PolicyScreen } from "../policy-screen";

export default async function AcceptPolicyPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const destination = typeof next === "string" && /^\/(catalog|reviews|reservations|practices|notifications|agenda|activities|laboratory-settings|schedules|attendance|blocks|reports)(?:[/?]|$)/.test(next)
    && !next.includes("\\") && !/[\u0000-\u001f]/.test(next) ? next : "/catalog";
  const session = (await cookies()).get("agenda_lab_session");
  if (!session) redirect("/");
  const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
  let status: Response;
  let accepted: boolean;
  try {
    status = await fetch(api + "/me/aceptaciones-politica", {
      headers: { cookie: "agenda_lab_session=" + encodeURIComponent(session.value) },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!status.ok && status.status !== 401) throw new Error("Status unavailable");
    accepted = status.ok && (await status.json()).accepted === true;
  } catch {
    return <SignInCard title="No pudimos verificar su aceptación">
      <p>Intente consultar el estado de la política nuevamente.</p>
      <Link className="catalog-button secondary" href={destination} prefetch={false}>Volver a consultar</Link>
    </SignInCard>;
  }
  if (status.status === 401) redirect("/");
  if (accepted) redirect(destination);
  return <PolicyScreen destination={destination} />;
}
