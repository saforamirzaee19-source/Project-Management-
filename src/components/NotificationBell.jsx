"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import useAuth from "../contexts/useAuth.js";
import { getNotifications } from "../services/notifications.js";

function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => getNotifications(signal),
    enabled: isAuthenticated,
    refetchInterval: 30000,
  });
  const unreadCount = (notificationsQuery.data ?? []).filter(
    (notification) => !notification.readAt,
  ).length;

  return (
    <Link
      aria-label={
        unreadCount
          ? `Notifications, ${unreadCount} unread`
          : "Notifications"
      }
      className="relative rounded-full border border-[#6B352A]/30 px-4 py-2 text-sm font-semibold transition hover:bg-[#FFF1A6]"
      href="/notifications"
      title={notificationsQuery.error?.message || "Notifications"}
    >
      Notifications
      {unreadCount > 0 && (
        <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-[#6B352A] px-1.5 py-0.5 text-xs text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}

export default NotificationBell;
