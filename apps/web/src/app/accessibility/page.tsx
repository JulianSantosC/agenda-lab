import Link from "next/link";
import { Tricolor } from "../catalog/catalog-parts";

export const metadata = { title: "Declaración de accesibilidad | AgendaLab" };

export default function AccessibilityPage() {
  return (
    <main className="catalog-main" id="main-content" tabIndex={-1}>
      <h1>Declaración de accesibilidad</h1>
      <p className="catalog-muted">AgendaLab busca que las personas puedan consultar actividades y gestionar sus reservas de laboratorio con autonomía.</p>
      <Tricolor />
      <section className="catalog-card">
        <h2>Herramientas disponibles</h2>
        <p>Desde «Accesibilidad», en el encabezado, puede ajustar el contraste, el tamaño y el espaciado del texto, subrayar enlaces, quitar los colores y pausar las animaciones.</p>
        <p>Puede usar el teclado para recorrer los controles y el enlace «Saltar al contenido principal» para omitir el encabezado.</p>
        <h2>Reporte una barrera</h2>
        <p>Si tiene dificultades para usar alguna pantalla, comuníquese con el soporte de la Facultad de Ingeniería e indique la pantalla y la acción que intentó realizar. Consulte la <Link href="/help">página de ayuda</Link>.</p>
      </section>
    </main>
  );
}
