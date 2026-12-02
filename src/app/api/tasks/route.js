import { json, readDatabase, writeDatabase } from "../_lib/db.js";
import { randomUUID } from "node:crypto";
import { auth } from "../../../auth.js";
import { validateAssignee } from "../_lib/tasks.js";
import {
  createActivityNotifications,
  sendNotificationEmails,
} from "../_lib/notifications.js";

function validateTask(task, projects) {
  if (!task || typeof task !== "object") {
    return "A task object is required.";
  }
  if (typeof task.title !== "string" || !task.title.trim()) {
    return "A task title is required.";
  }
  if (!String(task.projectId ?? "").trim()) {
    return "A task must belong to a project.";
  }
  if (!projects.some((project) => String(project.id) === String(task.projectId))) {
    return "Choose an available project.";
  }
  return null;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }
  const database = await readDatabase();
  return json(database.tasks ?? []);
}

export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }
  const task = await request.json();
  const database = await readDatabase();
  const error = validateTask(task, database.projects ?? []);
  if (error) {
    return json({ error }, 400);
  }
  const assigneeError = validateAssignee(
    task.assignee,
    database.accounts ?? [],
  );
  if (assigneeError) {
    return json({ error: assigneeError }, 400);
  }

  if (
    task.parentId &&
    !database.tasks?.some(
      (candidate) =>
        String(candidate.id) === String(task.parentId) &&
        String(candidate.projectId) === String(task.projectId),
    )
  ) {
    return json(
      { error: "Choose a parent task from the same project." },
      400,
    );
  }

  const now = new Date().toISOString();
  const created = {
    ...task,
    id: task.id || randomUUID(),
    followers: [session.user.id],
    createdBy: session.user.id,
    title: task.title.trim(),
    assignee: typeof task.assignee === "string" ? task.assignee.trim() : "",
    createdAt: task.createdAt || now,
    updatedAt: now,
    completedAt: task.status === "Completed" ? task.completedAt || now : null,
  };

  database.tasks ??= [];
  database.tasks.push(created);
  const { notifications, recipients } = createActivityNotifications(database, {
    actorId: session.user.id,
    entityType: "task",
    action: "created",
    entity: created,
  });
  await writeDatabase(database);
  await sendNotificationEmails(notifications, recipients);
  return json(created, 201);
}
