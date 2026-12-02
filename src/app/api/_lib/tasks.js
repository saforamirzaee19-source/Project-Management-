export function validateAssignee(assignee, accounts) {
  if (
    assignee === undefined ||
    assignee === null ||
    (typeof assignee === "string" && !assignee.trim())
  ) {
    return null;
  }
  if (
    typeof assignee !== "string" ||
    !accounts.some((account) => account.userId === assignee)
  ) {
    return "Choose an available user.";
  }
  return null;
}
