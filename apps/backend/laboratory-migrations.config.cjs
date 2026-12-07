const schema = process.env.LABORATORY_SCHEMA;

if (!schema || !/^[a-z][a-z0-9_]{0,62}$/.test(schema) || schema === "public" || schema.startsWith("pg_")) {
  throw new Error("Set LABORATORY_SCHEMA to the name of the laboratory's PostgreSQL schema.");
}

// The email outbox migration can arrive after HU-15 on an existing schema.
module.exports = { schema, "check-order": false };
