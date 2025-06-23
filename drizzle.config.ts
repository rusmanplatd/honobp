import type { Config } from "drizzle-kit";
import { env } from "./src/config/env";

export default {
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: env.DATABASE_URL || 'postgresql://postgres:Your_Strong_P455word@localhost:5432/honobp',
  },
  verbose: true,
  strict: true,
} satisfies Config;
