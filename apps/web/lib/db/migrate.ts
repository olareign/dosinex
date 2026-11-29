/* The forward-only migration runner and the migration files live in @dosinex/shared, so the API applies the same ones. */
export { migrate, readMigrations, splitStatements, MIGRATIONS_DIR, type Migration } from "@dosinex/shared/migrate";
