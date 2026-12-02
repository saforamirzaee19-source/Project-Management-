async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error || `Request failed with status ${response.status}.`);
  }
  return body;
}

export async function getNotifications(signal) {
  const notifications = await request("/api/notifications", { signal });
  if (!Array.isArray(notifications)) {
    throw new Error("The notifications API returned an invalid response.");
  }
  return notifications;
}

export function markNotificationRead(id) {
  return request("/api/notifications", {
    method: "PATCH",
    body: JSON.stringify({ id }),
  });
}

export function markAllNotificationsRead() {
  return request("/api/notifications", {
    method: "PATCH",
    body: JSON.stringify({ readAll: true }),
  });
}
