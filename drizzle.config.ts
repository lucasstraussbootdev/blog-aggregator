import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./src/db",
  dialect: "postgresql",
  dbCredentials: {
    url: "postgres://lucasstrauss@localhost:5432/gator",
  },
});
