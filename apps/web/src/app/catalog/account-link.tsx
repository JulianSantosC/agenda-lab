import Link from "next/link";
import { accountRoleLabels, type AccountProfile } from "../profile/account-profile";
import { CatalogIcon } from "./catalog-parts";

export function AccountLink({ profile, current }: { profile?: AccountProfile; current: boolean }) {
  const initials = profile?.fullName.trim().split(/\s+/).slice(0, 2)
    .map((name) => name.charAt(0)).join("").toLocaleUpperCase("es-CO");

  return (
    <Link className="catalog-nav-profile" href="/profile" aria-current={current ? "page" : undefined}>
      <span className="account-avatar" aria-hidden="true">{initials || <CatalogIcon name="profile" size={20} />}</span>
      <span className="account-name">
        <strong>{profile?.fullName || "Mi perfil"}</strong>
        {profile?.role && <small>{accountRoleLabels[profile.role]}</small>}
      </span>
      <span className="catalog-nav-icon" aria-hidden="true"><CatalogIcon name="profile" size={24} /></span>
      <span className="catalog-nav-short-label">Perfil</span>
    </Link>
  );
}
