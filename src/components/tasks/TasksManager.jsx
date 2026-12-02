"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import useCurrentUserId from "../../contexts/useCurrentUserId.js";
import useDebouncedValue from "../../hooks/useDebouncedValue.js";
import matchesFilter from "../../utils/matchesFilter.js";
import {
  createTask,
  deleteTask,
  getTasks,
  updateTask,
} from "../../services/tasks.js";
import { getProjects } from "../../services/projects.js";
import { getUsers } from "../../services/users.js";
import { updateTaskFollow } from "../../services/follows.js";
import LoadingState from "../LoadingState.jsx";
import DateRangeFilter from "../DateRangeFilter.jsx";
import TaskModal from "./TaskModal.jsx";
import matchesDateRange from "../../utils/matchesDateRange.js";

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function formatUserId(value, currentUserId, users) {
  if (!value) {
    return "—";
  }

  if (value === currentUserId) {
    return "You";
  }

  return (
    users.find((user) => String(user.userId) === String(value))?.displayName ??
    "Unknown user"
  );
}

function TasksManager({ projectId }) {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  const scopedProjectId =
    projectId === undefined ? undefined : String(projectId);
  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    queryFn: ({ signal }) => getTasks(signal),
  });
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: ({ signal }) => getProjects(signal),
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: ({ signal }) => getUsers(signal),
  });
  const allTasks = tasksQuery.data ?? [];
  const tasks = scopedProjectId
    ? allTasks.filter((task) => String(task.projectId) === scopedProjectId)
    : allTasks;
  const projects = projectsQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const projectById = new Map(
    projects.map((project) => [String(project.id), project]),
  );
  const taskById = new Map(tasks.map((task) => [String(task.id), task]));
  const [filter, setFilter] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const debouncedFilter = useDebouncedValue(filter);
  const normalizedFilter = debouncedFilter.trim().toLocaleLowerCase();
  const filteredTasks = tasks.filter((task) => {
    const project = projectById.get(String(task.projectId));
    const parentTask = taskById.get(String(task.parentId));
    const matchesText =
      !normalizedFilter ||
      matchesFilter([task, project, parentTask], normalizedFilter);
    const matchesUser =
      !userFilter ||
      String(task.assignee) === userFilter ||
      String(task.createdBy) === userFilter;
    const matchesDate = matchesDateRange(task.dueDate, fromDate, toDate);
    return matchesText && matchesUser && matchesDate;
  });
  const groupedTasksByProject = new Map();
  for (const task of filteredTasks) {
    const projectKey = String(task.projectId ?? "");
    let group = groupedTasksByProject.get(projectKey);
    if (!group) {
      const project = projectById.get(projectKey);
      group = {
        key: projectKey,
        title: project
          ? project.title || project.name || `Project ${project.id}`
          : projectKey
            ? `Project ${projectKey} (not found)`
            : "No project assigned",
        tasks: [],
      };
      groupedTasksByProject.set(projectKey, group);
    }
    group.tasks.push(task);
  }
  const taskGroups = [
    ...projects
      .map((project) => groupedTasksByProject.get(String(project.id)))
      .filter(Boolean),
    ...[...groupedTasksByProject.entries()]
      .filter(([projectKey]) => !projectById.has(projectKey))
      .map(([, group]) => group),
  ];
  const [modalTask, setModalTask] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState("");
  const [actionError, setActionError] = useState("");

  const createMutation = useMutation({
    mutationFn: createTask,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, task }) => updateTask(id, task),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });
  const deleteMutation = useMutation({
    mutationFn: deleteTask,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });
  const followMutation = useMutation({
    mutationFn: ({ id, following }) => updateTaskFollow(id, following),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
    onError: (error) => setActionError(error.message),
  });
  const saving = createMutation.isPending || updateMutation.isPending;

  function openCreateModal() {
    setModalTask(null);
    setModalError("");
    setModalOpen(true);
  }

  function openEditModal(task) {
    setModalTask(task);
    setModalError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (!saving) {
      setModalOpen(false);
    }
  }

  async function handleSave(taskData) {
    setModalError("");
    const now = new Date().toISOString();
    const savedTaskData =
      scopedProjectId === undefined
        ? taskData
        : { ...taskData, projectId: scopedProjectId };

    try {
      if (modalTask) {
        await updateMutation.mutateAsync({
          id: modalTask.id,
          task: {
            ...savedTaskData,
            createdBy: modalTask.createdBy || userId,
            createdAt: modalTask.createdAt || now,
            updatedAt: now,
            completedAt:
              savedTaskData.status === "Completed"
                ? modalTask.completedAt ||
                  (modalTask.status !== "Completed" ? now : undefined)
                : undefined,
          },
        });
      } else {
        await createMutation.mutateAsync({
          ...savedTaskData,
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
          completedAt:
            savedTaskData.status === "Completed" ? now : undefined,
        });
      }

      setModalOpen(false);
    } catch (error) {
      setModalError(error.message);
    }
  }

  async function handleDelete(task) {
    setActionError("");
    try {
      const currentTasks = await queryClient.fetchQuery({
        queryKey: ["tasks"],
        queryFn: ({ signal }) => getTasks(signal),
      });
      const childTasks = currentTasks.filter(
        (candidate) => String(candidate.parentId) === String(task.id),
      );
      if (childTasks.length > 0) {
        setActionError(
          `Couldn’t delete "${task.title}": delete or reassign its child tasks first.`,
        );
        return;
      }

      if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) {
        return;
      }

      await deleteMutation.mutateAsync(task.id);
    } catch (error) {
      setActionError(`Couldn’t delete "${task.title}": ${error.message}`);
    }
  }

  return (
    <section
      className="mt-8 rounded-2xl border border-[#6B352A]/15 bg-white p-5 md:p-6"
      id="tasks"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">
            {scopedProjectId === undefined ? "Tasks" : "Project tasks"}
          </h2>
          <p className="mt-1 text-sm">
            {scopedProjectId === undefined
              ? "Create and manage project tasks."
              : "Create and manage tasks for this project."}
          </p>
        </div>
        <button
          className="rounded-full bg-[#6B352A] px-5 py-2 font-semibold text-[#FFF1A6]"
          onClick={openCreateModal}
          type="button"
        >
          Create task
        </button>
      </div>

      {tasksQuery.isError ? (
        <div className="mt-5 rounded-xl border border-red-300 p-4">
          <p role="alert">Couldn’t load tasks: {tasksQuery.error.message}</p>
          <button
            className="mt-3 font-semibold underline underline-offset-2"
            onClick={() => tasksQuery.refetch()}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : projectsQuery.isError ? (
        <p className="mt-5 text-red-700" role="alert">
          Couldn’t load projects for task assignment:{" "}
          {projectsQuery.error.message}
        </p>
      ) : usersQuery.isError ? (
        <p className="mt-5 text-red-700" role="alert">
          Couldn’t load users for task assignment: {usersQuery.error.message}
        </p>
      ) : tasksQuery.isPending ||
        projectsQuery.isPending ||
        usersQuery.isPending ? (
        <div className="mt-5">
          <LoadingState label="Loading tasks…" />
        </div>
      ) : (
        <>
          {actionError && (
            <p className="mt-4 text-sm text-red-700" role="alert">
              {actionError}
            </p>
          )}
          <div className="mt-5 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm font-semibold">
              Filter tasks
              <input
                className="mt-2 w-full rounded-xl border border-[#6B352A]/30 px-4 py-3 font-normal outline-none focus:border-[#6B352A]"
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Search any task field"
                type="search"
                value={filter}
              />
            </label>
            <label className="block text-sm font-semibold">
              Filter by assignee or creator
              <select
                className="mt-2 w-full rounded-xl border border-[#6B352A]/30 bg-white px-4 py-3 font-normal outline-none focus:border-[#6B352A]"
                onChange={(event) => setUserFilter(event.target.value)}
                value={userFilter}
              >
                <option value="">All users</option>
                {users.map((user) => (
                  <option key={user.userId} value={user.userId}>
                    {user.displayName}
                  </option>
                ))}
              </select>
            </label>
            <DateRangeFilter
              fromDate={fromDate}
              onFromDateChange={setFromDate}
              onToDateChange={setToDate}
              toDate={toDate}
            />
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[1500px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#6B352A]/15 text-[#6B352A]/70">
                  {[
                    "Title",
                    "Priority",
                    "Status",
                    "Assignee",
                    "Project",
                    "Parent task",
                    "Due date",
                    "Created by",
                    "Created at",
                    "Updated at",
                    "Completed at",
                    "Actions",
                  ].map((heading) => (
                    <th
                      className="px-3 py-3 font-semibold"
                      key={heading}
                      scope="col"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#6B352A]/10">
                {taskGroups.map((group) => (
                  <Fragment key={`group-${group.key || "unassigned"}`}>
                    {scopedProjectId === undefined && (
                      <tr
                        className="bg-[#FFFDF5]"
                        key={`project-${group.key || "unassigned"}`}
                      >
                        <th
                          className="px-3 py-3 font-bold"
                          colSpan={12}
                          scope="rowgroup"
                        >
                          {group.title}
                          <span className="ml-2 font-normal text-[#6B352A]/70">
                            ({group.tasks.length}{" "}
                            {group.tasks.length === 1 ? "task" : "tasks"})
                          </span>
                        </th>
                      </tr>
                    )}
                    {group.tasks.map((task) => {
                      const project = projectById.get(
                        String(task.projectId),
                      );
                      const parentTask = taskById.get(
                        String(task.parentId),
                      );
                      const isFollowingProject =
                        project?.followers?.includes(userId) ?? false;
                      const isFollowingTask = Array.isArray(task.followers)
                        ? task.followers.includes(userId)
                        : task.createdBy === userId;
                      const followingViaProject =
                        isFollowingProject && !isFollowingTask;

                      return (
                        <tr key={task.id}>
                          <th className="px-3 py-4 font-semibold" scope="row">
                            {task.title}
                          </th>
                          <td className="px-3 py-4">{task.priority || "—"}</td>
                          <td className="px-3 py-4">{task.status || "—"}</td>
                          <td className="px-3 py-4">
                            {formatUserId(task.assignee, userId, users)}
                          </td>
                          <td className="px-3 py-4">
                            {project?.title || project?.name || "—"}
                          </td>
                          <td className="px-3 py-4">
                            {parentTask?.title || "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4">
                            {formatDate(task.dueDate)}
                          </td>
                          <td className="px-3 py-4">
                            {formatUserId(task.createdBy, userId, users)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4">
                            {formatDate(task.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4">
                            {formatDate(task.updatedAt)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4">
                            {formatDate(task.completedAt)}
                          </td>
                          <td className="px-3 py-4">
                            <div className="flex gap-3">
                              <button
                                className="font-semibold underline underline-offset-2 disabled:opacity-50"
                                disabled={
                                  followMutation.isPending ||
                                  followingViaProject
                                }
                                onClick={() =>
                                  followMutation.mutate({
                                    id: task.id,
                                    following: !isFollowingTask,
                                  })
                                }
                                title={
                                  followingViaProject
                                    ? "Following because you follow this project."
                                    : undefined
                                }
                                type="button"
                              >
                                {followingViaProject
                                  ? "Following via project"
                                  : isFollowingTask
                                    ? "Unfollow"
                                    : "Follow"}
                              </button>
                              <button
                                className="font-semibold underline underline-offset-2"
                                onClick={() => openEditModal(task)}
                                type="button"
                              >
                                Edit
                              </button>
                              <button
                                className="font-semibold text-red-700 underline underline-offset-2"
                                onClick={() => handleDelete(task)}
                                type="button"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
                {filteredTasks.length === 0 && (
                  <tr>
                    <td className="px-3 py-8 text-center" colSpan={12}>
                      {tasks.length === 0
                        ? "No tasks yet. Create one to get started."
                        : "No tasks match this filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {modalOpen && (
        <TaskModal
          error={modalError}
          onClose={closeModal}
          onSave={handleSave}
          projects={projects}
          users={users}
          projectId={scopedProjectId}
          saving={saving}
          task={modalTask}
          tasks={allTasks}
        />
      )}
    </section>
  );
}

export default TasksManager;
