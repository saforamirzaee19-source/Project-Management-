import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const databasePath = path.join(projectRoot, "db.json");
const email = process.argv[2]?.trim().toLowerCase();

if (!email || process.argv.length !== 3) {
  console.error(
    "Usage: npm run admin:promote -- <registered-user-email>",
  );
  process.exitCode = 1;
} else {
  const contents = await fs.readFile(databasePath, "utf8");
  const database = JSON.parse(contents);
  const account = database.accounts?.find(
    (candidate) => candidate.email === email,
  );

  if (!account) {
    console.error(
      `No account found for ${email}. Register this user in the app first.`,
    );
    process.exitCode = 1;
  } else if (account.role === "admin") {
    console.log(`${email} already has administrator access.`);
  } else {
    account.role = "admin";
    await fs.writeFile(
      databasePath,
      `${JSON.stringify(database, null, 2)}\n`,
      "utf8",
    );
    console.log(`Administrator access granted to ${email}.`);
  }
}
