import process from "node:process";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const email = process.argv[2]?.trim().toLowerCase();

if (!email || process.argv.length !== 3) {
  console.error(
    "Usage: npm run admin:promote -- <registered-user-email>",
  );
  process.exitCode = 1;
} else {
  const { readDatabase, writeDatabase } = await import(
    "../src/app/api/_lib/db.js"
  );
  const database = await readDatabase();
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
    await writeDatabase(database);
    console.log(`Administrator access granted to ${email}.`);
  }
}
