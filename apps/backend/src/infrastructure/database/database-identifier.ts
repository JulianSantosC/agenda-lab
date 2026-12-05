export const databaseIdentifierPattern = /^[1-9]\d{0,18}$/;

export function isDatabaseIdentifier(value: string): boolean {
  return databaseIdentifierPattern.test(value) && BigInt(value) <= 9_223_372_036_854_775_807n;
}
