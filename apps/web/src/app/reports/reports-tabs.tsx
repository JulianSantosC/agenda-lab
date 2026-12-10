import Link from "next/link";

const reports = [
  { href: "/reports/occupancy", label: "Ocupación" },
  { href: "/reports/no-show", label: "Inasistencia" },
  { href: "/reports/compliance", label: "Incumplimientos" },
  { href: "/reports/demand", label: "Demanda" },
  { href: "/reports/export", label: "Exportar" },
] as const;

export function ReportsTabs({ current }: { current: (typeof reports)[number]["href"] }) {
  return <nav className="reports-tabs" aria-label="Reportes">
    {reports.map(({ href, label }) => <Link key={href} href={href} aria-current={href === current ? "page" : undefined}>{label}</Link>)}
  </nav>;
}