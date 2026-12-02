export async function getUsers(signal) {
  const response = await fetch("/api/users", { signal });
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

  const users = await response.json();
  if (!Array.isArray(users)) {
    throw new Error("The users API returned an invalid response.");
  }
  return users;
}
