import { defineConfig } from "vitest/config";

// Unit tests build services by hand with fakes, so they need no decorator metadata and no database.
export default defineConfig({ test: { include: ["src/**/*.spec.ts"], environment: "node" } });
