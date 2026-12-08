import { randomUUID } from "node:crypto";
import { auth } from "../../../../../auth.js";
import { json, readDatabase, writeDatabase } from "../../../_lib/db.js";

export async function GET(_request, { params }) {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }

  const { id } = await params;
  const database = await readDatabase();
  if (!database.tasks?.some((task) => String(task.id) === String(id))) {
    return json({ error: "Task not found." }, 404);
  }

  const comments = (database.comments ?? [])
    .filter((comment) => String(comment.taskId) === String(id))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  return json(comments);
}

export async function POST(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }

  const { id } = await params;
  const database = await readDatabase();
  if (!database.tasks?.some((task) => String(task.id) === String(id))) {
    return json({ error: "Task not found." }, 404);
  }

  const body = await request.json();
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 2000) {
    return json(
      { error: "A comment between 1 and 2000 characters is required." },
      400,
    );
  }

  const author = database.accounts?.find(
    (account) => account.userId === session.user.id,
  );
  const comment = {
    id: randomUUID(),
    taskId: String(id),
    authorId: session.user.id,
    authorName: author?.displayName || session.user.name || "User",
    content,
    createdAt: new Date().toISOString(),
  };
  database.comments ??= [];
  database.comments.push(comment);
  await writeDatabase(database);
  return json(comment, 201);
}
