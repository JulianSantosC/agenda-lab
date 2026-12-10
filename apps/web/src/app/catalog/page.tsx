import { CatalogView } from "./catalog-view";

export default async function CatalogPage({ searchParams }: {
  searchParams: Promise<{ laboratoryId?: string; trainingFor?: string }>;
}) {
  const { laboratoryId, trainingFor } = await searchParams;
  return <CatalogView key={`${laboratoryId ?? ""}/${trainingFor ?? ""}`} laboratoryId={laboratoryId} trainingFor={trainingFor} />;
}
