"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SignInCard, SignInNotice, SignInProgress } from "./sign-in-card";

const errors = {
  "invalid-domain": {
    tone: "error",
    title: "Acceso denegado",
    message: "Solo se permiten cuentas institucionales con dominio @unal.edu.co.",
    action: "Ingresar con otra cuenta",
  },
  "unverified-email": {
    tone: "warning",
    title: "Su correo institucional requiere verificación",
    message: "Verifique su cuenta @unal.edu.co en Google e intente de nuevo. Si el problema continúa, escriba a soporte de la Facultad.",
    action: "Volver a intentar",
  },
  "google-error": {
    tone: "warning",
    title: "No fue posible conectar con el servicio de autenticación de Google",
    message: "Por favor, intente de nuevo más tarde.",
    action: "Reintentar",
  },
} as const;

export function SignIn({ error }: { error?: string | string[] }) {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    function reset() { setPending(false); }
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  if (pending) return <SignInProgress />;

  const notice = typeof error === "string" && Object.hasOwn(errors, error)
    ? errors[error as keyof typeof errors]
    : null;

  return (
    <SignInCard title="Agende su práctica de laboratorio" showBrand>
      {notice ? (
        <>
          <SignInNotice tone={notice.tone} title={notice.title}>{notice.message}</SignInNotice>
          <a className="catalog-button" href="/auth/google" onClick={showProgress}>{notice.action}</a>
          <Link className="catalog-button secondary" href="/">Volver al inicio</Link>
        </>
      ) : (
        <>
          <p>Ingrese con su cuenta institucional @unal.edu.co. No necesita crear una contraseña.</p>
          <a className="sign-in-google" href="/auth/google" onClick={showProgress}>
            <Image src="/sign-in/google.svg" alt="" width={20} height={20} />
            Ingresar con cuenta institucional
          </a>
          <p className="catalog-muted sign-in-caption">Solo cuentas institucionales verificadas</p>
          <Link className="sign-in-help" href="/help">¿Problemas para ingresar?</Link>
        </>
      )}
    </SignInCard>
  );

  function showProgress(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    setPending(true);
  }
}
