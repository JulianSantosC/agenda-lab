import Link from "next/link";
import { ReviewEntry } from "./review-entry";

export default function HomePage() {
  return (
    <main>
      <h1>AgendaLab</h1>
      <p>Gestión de reservas y asistencia a actividades de laboratorio.</p>
      <Link href="/catalog">Consultar el catálogo de actividades</Link>
      <ReviewEntry />
    </main>
  );
}
