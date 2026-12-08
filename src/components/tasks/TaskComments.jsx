"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  createTaskComment,
  getTaskComments,
} from "../../services/tasks.js";
import useCurrentUserId from "../../contexts/useCurrentUserId.js";
import LoadingState from "../LoadingState.jsx";

function getActiveMention(value, cursor) {
  const start = value.lastIndexOf("@", cursor - 1);
  if (
    start < 0 ||
    (start > 0 && !/\s/.test(value[start - 1]))
  ) {
    return null;
  }

  const query = value.slice(start + 1, cursor);
  if (query.includes("@") || query.includes("\n")) {
    return null;
  }

  return { start, end: cursor, query };
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function TaskComments({ taskId, project, users }) {
  const queryClient = useQueryClient();
  const currentUserId = useCurrentUserId();
  const [content, setContent] = useState("");
  const [mentionedUserIds, setMentionedUserIds] = useState([]);
  const [activeMention, setActiveMention] = useState(null);
  const queryKey = ["task-comments", taskId];
  const projectMemberIds = new Set([
    project?.owner,
    project?.createdBy,
    ...(Array.isArray(project?.members) ? project.members : []),
  ].filter(Boolean).map(String));
  const mentionableUsers = users.filter(
    (user) =>
      projectMemberIds.has(String(user.userId)) &&
      String(user.userId) !== String(currentUserId),
  );
  const matchingUsers = activeMention
    ? mentionableUsers.filter((user) =>
        user.displayName
          .toLocaleLowerCase()
          .includes(activeMention.query.trim().toLocaleLowerCase()),
      )
    : [];
  const commentsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getTaskComments(taskId, signal),
  });
  const createMutation = useMutation({
    mutationFn: (comment) =>
      createTaskComment(taskId, comment.content, comment.mentionedUserIds),
    onSuccess: async (comment) => {
      queryClient.setQueryData(queryKey, (comments = []) => [
        ...comments,
        comment,
      ]);
      setContent("");
      setMentionedUserIds([]);
      setActiveMention(null);
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  function handleContentChange(event) {
    const value = event.target.value;
    setContent(value);
    setActiveMention(getActiveMention(value, event.target.selectionStart));
  }

  function insertMention(user) {
    if (!activeMention) {
      return;
    }

    const mention = `@${user.displayName}`;
    setContent(
      `${content.slice(0, activeMention.start)}${mention} ${content.slice(activeMention.end)}`,
    );
    setMentionedUserIds((current) =>
      current.includes(user.userId) ? current : [...current, user.userId],
    );
    setActiveMention(null);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (content.trim()) {
      const validMentionIds = mentionedUserIds.filter((userId) => {
        const user = mentionableUsers.find(
          (candidate) => String(candidate.userId) === String(userId),
        );
        return user && content.includes(`@${user.displayName}`);
      });
      createMutation.mutate({
        content,
        mentionedUserIds: validMentionIds,
      });
    }
  }

  return (
    <section
      aria-labelledby="task-comments-heading"
      className="mt-6 border-t border-[#6B352A]/15 pt-5"
    >
      <h3 className="text-lg font-bold" id="task-comments-heading">
        Comments
      </h3>

      {commentsQuery.isError ? (
        <div className="mt-3 rounded-xl border border-red-300 p-3">
          <p className="text-sm text-red-700" role="alert">
            Couldn’t load comments: {commentsQuery.error.message}
          </p>
          <button
            className="mt-2 text-sm font-semibold underline underline-offset-2"
            onClick={() => commentsQuery.refetch()}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : commentsQuery.isPending ? (
        <div className="mt-3">
          <LoadingState label="Loading comments…" />
        </div>
      ) : commentsQuery.data.length === 0 ? (
        <p className="mt-3 text-sm text-[#6B352A]/70">
          No comments yet. Start the discussion.
        </p>
      ) : (
        <ol
          aria-label="Task comments"
          className="mt-3 max-h-56 space-y-3 overflow-y-auto"
        >
          {commentsQuery.data.map((comment) => (
            <li
              className="rounded-xl bg-[#FFFDF5] p-3"
              key={comment.id}
            >
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span className="font-semibold">{comment.authorName}</span>
                <time
                  className="text-[#6B352A]/70"
                  dateTime={comment.createdAt}
                >
                  {formatDate(comment.createdAt)}
                </time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                {comment.content}
              </p>
            </li>
          ))}
        </ol>
      )}

      <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
        <label
          className="block text-sm font-semibold"
          htmlFor="task-comment-content"
        >
          Add a comment
        </label>
        <textarea
          className="min-h-24 w-full rounded-xl border border-[#6B352A]/30 px-4 py-3 font-normal outline-none focus:border-[#6B352A]"
          id="task-comment-content"
          maxLength={2000}
          onChange={handleContentChange}
          placeholder="Share an update, ask a question, or type @ to mention a member…"
          value={content}
        />
        {matchingUsers.length > 0 && (
          <ul
            aria-label="Project members to mention"
            className="max-h-40 overflow-y-auto rounded-xl border border-[#6B352A]/20 bg-white p-1"
          >
            {matchingUsers.map((user) => (
              <li key={user.userId}>
                <button
                  className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#FFF1A6]"
                  onClick={() => insertMention(user)}
                  onMouseDown={(event) => event.preventDefault()}
                  type="button"
                >
                  {user.displayName}
                </button>
              </li>
            ))}
          </ul>
        )}
        {createMutation.isError && (
          <p className="text-sm text-red-700" role="alert">
            Couldn’t add comment: {createMutation.error.message}
          </p>
        )}
        <div className="flex justify-end">
          <button
            className="rounded-full bg-[#6B352A] px-5 py-2 font-semibold text-[#FFF1A6] disabled:opacity-60"
            disabled={!content.trim() || createMutation.isPending}
            type="submit"
          >
            {createMutation.isPending ? "Posting…" : "Post comment"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default TaskComments;
