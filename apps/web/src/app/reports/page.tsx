import { redirect } from "next/navigation";

// The sidebar link points here; the first report is the landing page.
export default function ReportsPage() {
  redirect("/reports/occupancy");
}