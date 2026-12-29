import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";

const envTestPath = resolve(process.cwd(), ".env.test");
if (existsSync(envTestPath)) {
  loadDotenv({ path: envTestPath, override: true });
}

process.env.NODE_ENV = "test";

/**
 * Safety guard ensuring integration tests never execute against
 * a production or normal development database.
 */
export function assertIsolatedTestEnvironment(): { databaseName: string } {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error(
      "DATABASE_URL is not set. Integration tests require apps/api/.env.test.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(dbUrl);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL.");
  }

  const databaseName = parsed.pathname.replace(/^\//, "");
  if (!databaseName.endsWith("_test")) {
    throw new Error(
      `Refusing to run integration tests against non-test database "${databaseName}". Database name must end with "_test".`,
    );
  }

  if (process.env.NODE_ENV !== "test") {
    throw new Error(
      `Refusing to run integration tests with NODE_ENV="${process.env.NODE_ENV}". Expected "test".`,
    );
  }

  return { databaseName };
}

assertIsolatedTestEnvironment();
