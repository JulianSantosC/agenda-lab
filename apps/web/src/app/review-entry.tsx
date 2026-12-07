"use client";

import Link from "next/link";
import { useCatalogData } from "./catalog/use-catalog-data";

export function ReviewEntry() {
  const { data } = useCatalogData<unknown[]>("me/review-laboratories");
  return data ? <p><Link href="/reviews">Solicitudes de reserva</Link></p> : null;
}
