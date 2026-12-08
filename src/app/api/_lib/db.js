import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../",
);
const legacyDatabasePath = path.join(root, "db.json");
const configuredDatabasePath = process.env.DATABASE_PATH?.trim();
const databasePath = configuredDatabasePath
  ? configuredDatabasePath === ":memory:"
    ? ":memory:"
    : path.resolve(root, configuredDatabasePath)
  : path.join(root, "db.sqlite");

if (databasePath !== ":memory:") {
  mkdirSync(path.dirname(databasePath), { recursive: true });
}

const database =
  globalThis.formaDatabase ??
  new DatabaseSync(databasePath);
globalThis.formaDatabase = database;

database.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS app_collections (
    name TEXT PRIMARY KEY
  );
  CREATE TABLE IF NOT EXISTS app_records (
    collection TEXT NOT NULL REFERENCES app_collections(name) ON DELETE CASCADE,
    record_id TEXT NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (collection, record_id)
  );
  CREATE TABLE IF NOT EXISTS app_metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);
let legacyJsonMigrated = Boolean(
  database
    .prepare("SELECT 1 FROM app_metadata WHERE key = 'legacy_json_migrated'")
    .get(),
);

function getRecordId(collection, record) {
  const field = collection === "accounts"
    ? "userId"
    : collection === "sessions"
      ? "sessionId"
      : "id";
  const id = record?.[field];
  if (id === undefined || id === null || String(id).trim() === "") {
    throw new Error(
      `Cannot store a record in "${collection}" without a "${field}".`,
    );
  }
  return String(id);
}

function replaceDatabase(contents, markLegacyJsonMigrated = false) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec("DELETE FROM app_collections; DELETE FROM app_metadata;");
    const insertCollection = database.prepare(
      "INSERT INTO app_collections (name) VALUES (?)",
    );
    const insertRecord = database.prepare(
      "INSERT INTO app_records (collection, record_id, data) VALUES (?, ?, ?)",
    );
    const insertMetadata = database.prepare(
      "INSERT INTO app_metadata (key, value) VALUES (?, ?)",
    );

    for (const [collection, records] of Object.entries(contents)) {
      if (Array.isArray(records)) {
        insertCollection.run(collection);
        for (const record of records) {
          insertRecord.run(
            collection,
            getRecordId(collection, record),
            JSON.stringify(record),
          );
        }
      } else {
        insertMetadata.run(collection, JSON.stringify(records));
      }
    }

    if (markLegacyJsonMigrated || legacyJsonMigrated) {
      insertMetadata.run("legacy_json_migrated", JSON.stringify(true));
    }
    database.exec("COMMIT");
    legacyJsonMigrated ||= markLegacyJsonMigrated;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function migrateLegacyDatabase() {
  const migrated = database
    .prepare("SELECT 1 FROM app_metadata WHERE key = 'legacy_json_migrated'")
    .get();
  if (migrated) {
    return;
  }

  const existingRecords = database
    .prepare("SELECT COUNT(*) AS count FROM app_records")
    .get().count;
  if (existingRecords > 0) {
    database
      .prepare(
        "INSERT INTO app_metadata (key, value) VALUES ('legacy_json_migrated', 'true')",
      )
      .run();
    legacyJsonMigrated = true;
    return;
  }

  if (!existsSync(legacyDatabasePath)) {
    return;
  }

  const legacyContents = JSON.parse(
    readFileSync(legacyDatabasePath, "utf8"),
  );
  if (
    !legacyContents ||
    typeof legacyContents !== "object" ||
    Array.isArray(legacyContents)
  ) {
    throw new Error("The legacy db.json file must contain a JSON object.");
  }
  legacyContents.sessions ??= [];
  replaceDatabase(legacyContents, true);
}

migrateLegacyDatabase();

export async function readDatabase() {
  const contents = {};
  const collections = database
    .prepare("SELECT name FROM app_collections ORDER BY rowid")
    .all();
  for (const { name } of collections) {
    contents[name] = [];
  }

  const records = database
    .prepare("SELECT collection, data FROM app_records ORDER BY rowid")
    .all();
  for (const { collection, data } of records) {
    contents[collection].push(JSON.parse(data));
  }

  const metadata = database
    .prepare("SELECT key, value FROM app_metadata")
    .all();
  for (const { key, value } of metadata) {
    if (key !== "legacy_json_migrated") {
      contents[key] = JSON.parse(value);
    }
  }

  contents.sessions ??= [];
  contents.comments ??= [];
  return contents;
}

export async function writeDatabase(contents) {
  replaceDatabase(contents);
}

export function json(data, status = 200) {
  return Response.json(data, { status });
}
