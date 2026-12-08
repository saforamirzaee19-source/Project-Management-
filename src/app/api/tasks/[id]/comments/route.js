import { randomUUID } from "node:crypto";
import { auth } from "../../../../../auth.js";
import { json, readDatabase, writeDatabase } from "../../../_lib/db.js";
import { sendNotificationEmails } from "../../../_lib/notifications.js";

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
  const task = database.tasks?.find(
    (candidate) => String(candidate.id) === String(id),
  );
  if (!task) {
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

  if (
    body?.mentionedUserIds !== undefined &&
    (!Array.isArray(body.mentionedUserIds) ||
      body.mentionedUserIds.some(
        (userId) => typeof userId !== "string" || !userId.trim(),
      ))
  ) {
    return json({ error: "Mentioned users must be provided as a list." }, 400);
  }

  const project = database.projects?.find(
    (candidate) => String(candidate.id) === String(task.projectId),
  );
  const projectMemberIds = new Set(
    [
      project?.owner,
      project?.createdBy,
      ...(Array.isArray(project?.members) ? project.members : []),
    ]
      .filter(Boolean)
      .map(String),
  );
  const mentionedUserIds = [
    ...new Set(
      (body.mentionedUserIds ?? [])
        .filter((userId) => typeof userId === "string")
        .map((userId) => userId.trim())
        .filter(Boolean),
    ),
  ];
  const mentionedUsers = mentionedUserIds.map((userId) =>
    (database.accounts ?? []).find(
      (account) => String(account.userId) === userId,
    ),
  );
  if (
    mentionedUsers.some(
      (user) =>
        !user ||
        !projectMemberIds.has(String(user.userId)) ||
        String(user.userId) === String(session.user.id) ||
        !content.includes(`@${user.displayName}`),
    )
  ) {
    return json(
      { error: "You can only mention project members named in the comment." },
      400,
    );
  }

  const author = database.accounts?.find(
    (account) => account.userId === session.user.id,
  );
  const authorName = author?.displayName || session.user.name || "User";
  const createdAt = new Date().toISOString();
  const comment = {
    id: randomUUID(),
    taskId: String(id),
    authorId: session.user.id,
    authorName,
    content,
    mentionedUserIds: mentionedUsers
      .filter((user) => String(user.userId) !== String(session.user.id))
      .map((user) => user.userId),
    createdAt,
  };
  database.comments ??= [];
  database.comments.push(comment);
  database.notifications ??= [];
  const recipients = mentionedUsers.filter(
    (user) => String(user.userId) !== String(session.user.id),
  );
  const notifications = recipients.map((recipient) => ({
    id: randomUUID(),
    userId: recipient.userId,
    actorId: session.user.id,
    entityType: "task",
    entityId: String(task.id),
    projectId: project ? String(project.id) : null,
    title: "You were mentioned in a comment",
    message: `${authorName} mentioned you in a comment on "${task.title || "Untitled"}".`,
    href: project
      ? `/project/${encodeURIComponent(String(project.id))}#tasks`
      : "/tasks",
    createdAt,
    readAt: null,
  }));
  database.notifications.push(...notifications);
  await writeDatabase(database);
  await sendNotificationEmails(notifications, recipients);
  return json(comment, 201);
}
