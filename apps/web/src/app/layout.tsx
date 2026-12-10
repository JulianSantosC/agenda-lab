import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccessibilityProvider } from "./shell/accessibility";
import { AppHeader } from "./shell/app-header";
import "./globals.css";
import "./shell/app.css";

export const metadata: Metadata = {
  title: "AgendaLab",
  description: "Gestión de reservas y asistencia a actividades de laboratorio.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body>
        <div className="app-shell">
          <AccessibilityProvider>
            <AppHeader />
            {children}
            <footer className="app-footer">
              <span className="app-copyright">© 2026 AgendaLab · Algunos derechos reservados</span>
              <span>Facultad de Ingeniería &nbsp;|&nbsp; <Link href="/help">¿Necesita ayuda?</Link></span>
              <span>Versión 1.0 · <Link href="/privacy">Tratamiento de datos personales</Link></span>
            </footer>
          </AccessibilityProvider>
        </div>
      </body>
    </html>
  );
}
