export function readPort(variable: string, defaultPort: number): number {
  const port = Number(process.env[variable] ?? defaultPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${variable} debe ser un puerto entre 1 y 65535.`);
  }
  return port;
}
