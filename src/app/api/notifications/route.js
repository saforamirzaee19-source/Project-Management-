import { auth } from "../../../auth.js";
import { json, readDatabase, writeDatabase } from "../_lib/db.js";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }

  const database = await readDatabase();
  const notifications = (database.notifications ?? [])
    .filter((notification) => notification.userId === session.user.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return json(notifications);
}

export async function PATCH(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return json({ error: "Authentication required." }, 401);
  }

  const body = await request.json();
  if (body?.readAll !== true && typeof body?.id !== "string") {
    return json({ error: "Provide a notification ID or readAll boolean." }, 400);
  }

  const database = await readDatabase();
  database.notifications ??= [];
  const userNotifications = database.notifications.filter(
    (notification) => notification.userId === session.user.id,
  );

  if (body.readAll === true) {
    const readAt = new Date().toISOString();
    let updatedCount = 0;
    for (const notification of userNotifications) {
      if (!notification.readAt) {
        notification.readAt = readAt;
        updatedCount += 1;
      }
    }
    await writeDatabase(database);
    return json({ updatedCount });
  }

  const notification = userNotifications.find(
    (candidate) => candidate.id === body.id,
  );
  if (!notification) {
    return json({ error: "Notification not found." }, 404);
  }

  notification.readAt ??= new Date().toISOString();
  await writeDatabase(database);
  return json(notification);
}
