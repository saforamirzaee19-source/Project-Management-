import { auth } from "../../../auth.js";
import { json, readDatabase } from "../_lib/db.js";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }

  const database = await readDatabase();
  return json(
    (database.accounts ?? []).map((account) => ({
      userId: account.userId,
      displayName: account.displayName,
    })),
  );
}
