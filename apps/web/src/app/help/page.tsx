import Link from "next/link";
import { SignInCard } from "../sign-in/sign-in-card";

export default function HelpPage() {
  return (
    <SignInCard title="¿Problemas para ingresar?">
      <p>Compruebe que seleccionó su cuenta @unal.edu.co y que su correo está verificado en Google.</p>
      <p>Si el problema continúa, comuníquese con el soporte de la Facultad de Ingeniería.</p>
      <Link className="catalog-button secondary" href="/">Volver al inicio</Link>
    </SignInCard>
  );
}
