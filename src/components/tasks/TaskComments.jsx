"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  createTaskComment,
  getTaskComments,
} from "../../services/tasks.js";
import LoadingState from "../LoadingState.jsx";

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function TaskComments({ taskId }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState("");
  const queryKey = ["task-comments", taskId];
  const commentsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getTaskComments(taskId, signal),
  });
  const createMutation = useMutation({
    mutationFn: (comment) => createTaskComment(taskId, comment),
    onSuccess: async (comment) => {
      queryClient.setQueryData(queryKey, (comments = []) => [
        ...comments,
        comment,
      ]);
      setContent("");
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    if (content.trim()) {
      createMutation.mutate(content);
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
          onChange={(event) => setContent(event.target.value)}
          placeholder="Share an update or ask a question…"
          value={content}
        />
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
