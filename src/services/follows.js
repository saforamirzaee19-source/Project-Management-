async function updateFollow(path, following) {
  const response = await fetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ following }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error || `Request failed with status ${response.status}.`);
  }
  return body;
}

export function updateProjectFollow(id, following) {
  return updateFollow(
    `/api/projects/${encodeURIComponent(id)}/follow`,
    following,
  );
}

export function updateTaskFollow(id, following) {
  return updateFollow(
    `/api/tasks/${encodeURIComponent(id)}/follow`,
    following,
  );
}
