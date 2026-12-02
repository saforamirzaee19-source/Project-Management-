"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import Header from "../components/Header.jsx";
import LoadingState from "../components/LoadingState.jsx";
import Sidebar from "../components/Sidebar.jsx";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notifications.js";

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function Notifications() {
  const queryClient = useQueryClient();
  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => getNotifications(signal),
    refetchInterval: 30000,
  });
  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markAllReadMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter(
    (notification) => !notification.readAt,
  ).length;
  const mutationError =
    markReadMutation.error || markAllReadMutation.error;

  return (
    <div className="min-h-screen bg-[#FFFDF5] text-[#6B352A]">
      <Sidebar />
      <div className="min-w-0 md:ml-60">
        <Header page="notifications" />
        <main className="p-6 md:p-8">
          <section className="mx-auto max-w-4xl">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-[#6B352A]/65">
                  Updates
                </p>
                <h2 className="mt-2 text-3xl font-bold">Notifications</h2>
                <p className="mt-2 text-[#6B352A]/75">
                  {unreadCount} unread
                </p>
              </div>
              <button
                className="rounded-full border border-[#6B352A]/30 px-4 py-2 text-sm font-semibold transition hover:bg-[#FFF1A6] disabled:cursor-not-allowed disabled:opacity-50"
                disabled={
                  unreadCount === 0 ||
                  markAllReadMutation.isPending ||
                  markReadMutation.isPending
                }
                onClick={() => markAllReadMutation.mutate()}
                type="button"
              >
                {markAllReadMutation.isPending
                  ? "Marking…"
                  : "Mark all as read"}
              </button>
            </div>

            {mutationError && (
              <p className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
                Couldn’t update notification: {mutationError.message}
              </p>
            )}

            {notificationsQuery.isError ? (
              <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
                <p role="alert">
                  Couldn’t load notifications:{" "}
                  {notificationsQuery.error.message}
                </p>
                <button
                  className="mt-3 font-semibold underline"
                  onClick={() => notificationsQuery.refetch()}
                  type="button"
                >
                  Try again
                </button>
              </div>
            ) : notificationsQuery.isPending ? (
              <LoadingState label="Loading notifications…" />
            ) : notifications.length === 0 ? (
              <p className="rounded-2xl border border-[#6B352A]/15 bg-white p-6 text-[#6B352A]/70">
                You don’t have any notifications yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#6B352A]/10 overflow-hidden rounded-2xl border border-[#6B352A]/15 bg-white">
                {notifications.map((notification) => (
                  <li
                    className={`flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between ${
                      notification.readAt ? "" : "bg-[#FFFDF5]"
                    }`}
                    key={notification.id}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {!notification.readAt && (
                          <span
                            aria-label="Unread"
                            className="mr-2 inline-block size-2 rounded-full bg-[#6B352A] align-middle"
                          />
                        )}
                        {notification.title}
                      </p>
                      <p className="mt-1 text-sm text-[#6B352A]/80">
                        {notification.message}
                      </p>
                      <time
                        className="mt-2 block text-xs text-[#6B352A]/60"
                        dateTime={notification.createdAt}
                      >
                        {formatDate(notification.createdAt)}
                      </time>
                    </div>
                    <div className="flex shrink-0 items-center gap-4">
                      <Link
                        className="text-sm font-semibold underline underline-offset-2"
                        href={notification.href || "/dashboard"}
                      >
                        Open
                      </Link>
                      {!notification.readAt && (
                        <button
                          className="text-sm font-semibold underline underline-offset-2 disabled:opacity-50"
                          disabled={
                            markReadMutation.isPending ||
                            markAllReadMutation.isPending
                          }
                          onClick={() =>
                            markReadMutation.mutate(notification.id)
                          }
                          type="button"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

export default Notifications;
