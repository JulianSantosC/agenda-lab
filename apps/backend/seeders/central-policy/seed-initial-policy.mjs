import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

const version = "1.0";
const name = "Política de Tratamiento de Datos Personales";
const documentPath = "/policies/data-policy-v1.pdf";
const pdf = await readFile(new URL("../../../web/public" + documentPath, import.meta.url));
if (!pdf.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
  throw new Error("El archivo debe ser un PDF.");
}
const hash = createHash("sha256").update(pdf).digest("hex");
if (!process.env.DATABASE_URL) throw new Error("Configure DATABASE_URL.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("LOCK TABLE public.data_policies IN SHARE ROW EXCLUSIVE MODE");
  const { rows } = await client.query(
    "SELECT hash, file_path, is_current FROM public.data_policies WHERE name = $1 AND version = $2",
    [name, version],
  );
  if (rows.length) {
    if (rows[0].hash !== hash || rows[0].file_path !== documentPath || !rows[0].is_current) {
      throw new Error("La versión registrada difiere del PDF o ya no está vigente. Revise las versiones.");
    }
    console.log("La versión ya está registrada.");
  } else {
    const current = await client.query("SELECT id FROM public.data_policies WHERE is_current");
    if (current.rowCount) throw new Error("Ya existe una política vigente. Revise cuál se debe publicar.");
    await client.query(
      `INSERT INTO public.data_policies (name, version, file_path, hash, is_current)
       VALUES ($1, $2, $3, $4, true)`,
      [name, version, documentPath, hash],
    );
  }
  await client.query("COMMIT");
  console.log("Política vigente:", version, documentPath);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
