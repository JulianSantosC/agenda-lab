"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignInCard, SignInNotice, SignInProgress } from "../sign-in-card";

interface Profile {
  fullName: string;
  email: string;
}

export default function FirstSignInPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setFailed(true);
    }, 15000);

    async function readProfile() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Session profile unavailable.");
        const user: Profile = await response.json();
        setProfile(user);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void readProfile();
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  if (failed) {
    return (
      <SignInCard title="No pudimos consultar su perfil">
        <p>Vuelva al inicio para ingresar con su cuenta institucional.</p>
        <Link className="catalog-button secondary" href="/">Volver al inicio</Link>
      </SignInCard>
    );
  }
  if (!profile) return <SignInProgress />;

  return (
    <SignInCard title={`¡Bienvenido/a, ${profile.fullName}!`}>
      <p>Creamos su perfil con estos datos:</p>
      <dl className="sign-in-profile">
        <div><dt>Nombre:</dt><dd>{profile.fullName}</dd></div>
        <div><dt>Correo:</dt><dd>{profile.email}</dd></div>
        <div><dt>Rol:</dt><dd>Estudiante</dd></div>
      </dl>
      <SignInNotice tone="info" title="Sobre su rol">
        Si usted es docente o administrador, el administrador actualizará su rol.
      </SignInNotice>
      <Link className="catalog-button" href="/privacy/accept">Continuar</Link>
    </SignInCard>
  );
}
