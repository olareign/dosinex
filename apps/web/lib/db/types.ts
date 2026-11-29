/*
 * The one shape of "a Postgres connection" the app uses, shared with the API (@dosinex/shared). Production binds it to
 * Neon (lib/db/neon.ts); tests bind it to an in-process Postgres (test/pg.ts).
 */
export { isUniqueViolation, iso, type Db, type Row, type Statement } from "@dosinex/shared";
