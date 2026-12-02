import { json, readDatabase, writeDatabase } from "../../_lib/db.js";
import { auth } from "../../../../auth.js";
import {
  createActivityNotifications,
  sendNotificationEmails,
} from "../../_lib/notifications.js";

export async function PUT(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) return json({ error: "Authentication required." }, 401);
  const { id } = await params;
  const project = await request.json();
  if (!project || typeof project.title !== "string" || !project.title.trim()) {
    return json({ error: "A project title is required." }, 400);
  }

  const database = await readDatabase();
  const index = database.projects?.findIndex(
    (candidate) => String(candidate.id) === String(id),
  ) ?? -1;
  if (index < 0) {
    return json({ error: "Project not found." }, 404);
  }

  const previous = database.projects[index];
  const now = new Date().toISOString();
  database.projects[index] = {
    ...previous,
    ...project,
    followers: Array.isArray(previous.followers) ? previous.followers : [],
    title: project.title.trim(),
    updatedAt: now,
    completedAt:
      project.status === "Completed"
        ? previous.completedAt || now
        : null,
  };
  const { notifications, recipients } = createActivityNotifications(database, {
    actorId: session.user.id,
    entityType: "project",
    action: "updated",
    entity: database.projects[index],
  });
  await writeDatabase(database);
  await sendNotificationEmails(notifications, recipients);
  return json(database.projects[index]);
}

export async function DELETE(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) return json({ error: "Authentication required." }, 401);
  const { id } = await params;
  const database = await readDatabase();
  if (!database.projects?.some((project) => String(project.id) === String(id))) {
    return json({ error: "Project not found." }, 404);
  }
  if (database.tasks?.some((task) => String(task.projectId) === String(id))) {
    return json(
      { error: "Delete or move this project's tasks before deleting it." },
      409,
    );
  }

  const project = database.projects.find(
    (candidate) => String(candidate.id) === String(id),
  );
  const { notifications, recipients } = createActivityNotifications(database, {
    actorId: session.user.id,
    entityType: "project",
    action: "deleted",
    entity: project,
  });
  database.projects = database.projects.filter(
    (project) => String(project.id) !== String(id),
  );
  await writeDatabase(database);
  await sendNotificationEmails(notifications, recipients);
  return new Response(null, { status: 204 });
}
