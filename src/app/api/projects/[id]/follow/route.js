import { auth } from "../../../../../auth.js";
import { json, readDatabase, writeDatabase } from "../../../_lib/db.js";

export async function PATCH(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }

  const body = await request.json();
  if (typeof body?.following !== "boolean") {
    return json({ error: "A following boolean is required." }, 400);
  }

  const { id } = await params;
  const database = await readDatabase();
  const project = database.projects?.find(
    (candidate) => String(candidate.id) === String(id),
  );
  if (!project) {
    return json({ error: "Project not found." }, 404);
  }

  const followers = Array.isArray(project.followers) ? project.followers : [];
  project.followers = body.following
    ? [...new Set([...followers, session.user.id])]
    : followers.filter((userId) => userId !== session.user.id);
  await writeDatabase(database);
  return json({ following: body.following, followers: project.followers });
}
