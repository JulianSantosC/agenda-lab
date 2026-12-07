import Image from "next/image";
import type { ReactNode } from "react";
import "./sign-in.css";

export function SignInCard({
  title,
  showBrand = false,
  children,
}: {
  title?: string;
  showBrand?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="sign-in-main" id="main-content" tabIndex={-1}>
      <div className="sign-in-card catalog-card">
        {showBrand && (
          <div className="sign-in-brand">
            <Image src="/sign-in/calendar.svg" alt="" width={32} height={32} />
            AgendaLab
          </div>
        )}
        {title && <><h1>{title}</h1><div className="tricolor" aria-hidden="true" /></>}
        {children}
      </div>
    </main>
  );
}

export function SignInNotice({
  tone,
  title,
  children,
}: {
  tone: "error" | "warning" | "info";
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={`sign-in-notice ${tone}`} role={tone === "info" ? undefined : "alert"}>
      <Image src={`/sign-in/${tone}.svg`} alt="" width={24} height={24} />
      <div><h2>{title}</h2><p>{children}</p></div>
    </div>
  );
}

export function SignInProgress() {
  return (
    <SignInCard>
      <div className="sign-in-progress" role="status">
        <Image src="/sign-in/spinner.svg" alt="" width={48} height={48} />
        Verificando su cuenta institucional…
      </div>
    </SignInCard>
  );
}
