import "server-only";

export interface CurrentPolicy {
  id: string;
  name: string;
  version: string;
  documentPath: string;
}

export async function currentPolicy(): Promise<CurrentPolicy | null> {
  const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:3001";
  const response = await fetch(api + "/privacidad/politica-vigente", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Policy unavailable");
  return response.json();
}
