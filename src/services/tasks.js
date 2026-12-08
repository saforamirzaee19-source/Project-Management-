async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    try {
      const body = await response.json();
      if (body?.error) {
        message = body.error;
      }
    } catch {
      // Keep the status-based error when the server has no JSON body.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export async function getTasks(signal) {
  const tasks = await request("/api/tasks", { signal });

  if (!Array.isArray(tasks)) {
    throw new Error("The tasks API returned an invalid response.");
  }

  return tasks;
}

export function createTask(task) {
  assertProjectId(task);
  return request("/api/tasks", {
    method: "POST",
    body: JSON.stringify(task),
  });
}

export function updateTask(id, task) {
  assertProjectId(task);
  return request(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(task),
  });
}

function assertProjectId(task) {
  if (!task || String(task.projectId ?? "").trim() === "") {
    throw new Error("A task must belong to a project.");
  }
}

export function deleteTask(id) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function getTaskComments(id, signal) {
  const comments = await request(
    `/api/tasks/${encodeURIComponent(id)}/comments`,
    { signal },
  );

  if (!Array.isArray(comments)) {
    throw new Error("The task comments API returned an invalid response.");
  }

  return comments;
}

export function createTaskComment(id, content, mentionedUserIds = []) {
  return request(`/api/tasks/${encodeURIComponent(id)}/comments`, {
    method: "POST",
    body: JSON.stringify({ content, mentionedUserIds }),
  });
}
