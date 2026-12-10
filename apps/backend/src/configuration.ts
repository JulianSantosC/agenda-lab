export function readPort(variable: string, defaultPort: number): number {
  const port = Number(process.env[variable] ?? defaultPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${variable} must be a port between 1 and 65535.`);
  }
  return port;
}

// Public URL of the web app, used for links inside emails.
export function readAppBaseUrl(): string {
  const value = process.env.APP_BASE_URL ?? (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3000");
  if (!value) throw new Error("Set APP_BASE_URL to the public URL of the web app.");
  return value.replace(/\/+$/, "");
}