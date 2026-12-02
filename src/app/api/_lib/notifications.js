import { randomUUID } from "node:crypto";
import process from "node:process";

export function createActivityNotifications(
  database,
  { actorId, entityType, action, entity },
) {
  database.notifications ??= [];

  const project =
    entityType === "project"
      ? entity
      : database.projects?.find(
          (candidate) =>
            String(candidate.id) === String(entity.projectId),
        );
  const followers =
    entityType === "project"
      ? Array.isArray(entity.followers)
        ? entity.followers
        : []
      : [
          ...(Array.isArray(entity.followers)
            ? entity.followers
            : [entity.createdBy]),
          ...(project?.followers ?? []),
        ];
  const followerIds = new Set(followers.filter(Boolean).map(String));
  const recipients = (database.accounts ?? []).filter(
    (account) =>
      account.userId !== actorId &&
      (account.role === "admin" || followerIds.has(String(account.userId))),
  );
  const actor = database.accounts?.find(
    (account) => account.userId === actorId,
  );
  const entityName = entity.title || "Untitled";
  const label = entityType === "project" ? "Project" : "Task";
  const title = `${label} ${action}`;
  const message = `${actor?.displayName || "A user"} ${action} "${entityName}".`;
  const href =
    entityType === "project"
      ? action === "deleted"
        ? "/projects"
        : `/project/${encodeURIComponent(String(entity.id))}`
      : project
        ? `/project/${encodeURIComponent(String(project.id))}#tasks`
        : "/tasks";
  const createdAt = new Date().toISOString();
  const notifications = recipients.map((recipient) => ({
    id: randomUUID(),
    userId: recipient.userId,
    actorId,
    entityType,
    entityId: String(entity.id),
    projectId: project ? String(project.id) : null,
    title,
    message,
    href,
    createdAt,
    readAt: null,
  }));

  database.notifications.push(...notifications);
  return { notifications, recipients };
}

export async function sendNotificationEmails(notifications, recipients) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    if (notifications.length > 0) {
      console.warn(
        "Notification emails were not sent. Configure RESEND_API_KEY and RESEND_FROM_EMAIL.",
      );
    }
    return;
  }

  const recipientsById = new Map(
    recipients.map((recipient) => [recipient.userId, recipient]),
  );
  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );

  await Promise.all(
    notifications.map(async (notification) => {
      const recipient = recipientsById.get(notification.userId);
      if (!recipient?.email) {
        console.error(
          `Notification email skipped for notification ${notification.id}: recipient email is missing.`,
        );
        return;
      }

      let response;
      try {
        response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: recipient.email,
            subject: `Forma: ${notification.title}`,
            text: `${notification.message}\n\nOpen Forma: ${appUrl}${notification.href}`,
          }),
        });
      } catch (error) {
        console.error(
          `Notification email failed for notification ${notification.id}: ${error.message}`,
        );
        return;
      }

      if (!response.ok) {
        console.error(
          `Notification email failed for notification ${notification.id}: Resend returned HTTP ${response.status}.`,
        );
      }
    }),
  );
}
