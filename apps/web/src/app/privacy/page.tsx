import Link from "next/link";
import { SignInCard } from "../sign-in/sign-in-card";

export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const policyUrl = process.env.PRIVACY_POLICY_URL;

  return (
    <SignInCard title="Tratamiento de datos personales">
      {policyUrl
        ? <a className="catalog-button" href={policyUrl}>Consultar la política de tratamiento de datos (PDF)</a>
        : <p>La política de tratamiento de datos personales aún no está disponible para consulta.</p>}
      <Link className="catalog-button secondary" href="/">Volver al inicio</Link>
    </SignInCard>
  );
}
