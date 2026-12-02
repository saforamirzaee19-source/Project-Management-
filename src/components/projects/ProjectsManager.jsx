"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import Link from "next/link";
import {
  createProject,
  deleteProject,
  getProjects,
  updateProject,
} from "../../services/projects.js";
import { getTasks } from "../../services/tasks.js";
import { getUsers } from "../../services/users.js";
import { updateProjectFollow } from "../../services/follows.js";
import matchesDateRange from "../../utils/matchesDateRange.js";
import useCurrentUserId from "../../contexts/useCurrentUserId.js";
import useDebouncedValue from "../../hooks/useDebouncedValue.js";
import matchesFilter from "../../utils/matchesFilter.js";
import LoadingState from "../LoadingState.jsx";
import DateRangeFilter from "../DateRangeFilter.jsx";
import ProjectModal from "./ProjectModal.jsx";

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

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function ProjectsManager() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: ({ signal }) => getProjects(signal),
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: ({ signal }) => getUsers(signal),
  });
  const projects = projectsQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const [filter, setFilter] = useState("");
  const debouncedFilter = useDebouncedValue(filter);
  const [userFilter, setUserFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [modalProject, setModalProject] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState("");
  const [actionError, setActionError] = useState("");

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, project }) => updateProject(id, project),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
  const deleteMutation = useMutation({
    mutationFn: deleteProject,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
  const followMutation = useMutation({
    mutationFn: ({ id, following }) => updateProjectFollow(id, following),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
    onError: (error) => setActionError(error.message),
  });

  const saving = createMutation.isPending || updateMutation.isPending;
  const normalizedFilter = debouncedFilter.trim().toLocaleLowerCase();
  const filteredProjects = projects.filter((project) => {
    const matchesText =
      !normalizedFilter || matchesFilter(project, normalizedFilter);
    const projectUsers = [
      project.owner || project.createdBy,
      ...(Array.isArray(project.members) ? project.members : []),
    ];
    const matchesUser =
      !userFilter ||
      projectUsers.some((projectUser) => String(projectUser) === userFilter);
    const matchesDate = matchesDateRange(project.dueDate, fromDate, toDate);
    return matchesText && matchesUser && matchesDate;
  });

  function openCreateModal() {
    setModalProject(null);
    setModalError("");
    setModalOpen(true);
  }

  function openEditModal(project) {
    setModalProject(project);
    setModalError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (!saving) {
      setModalOpen(false);
    }
  }

  async function handleSave(projectData) {
    setModalError("");

    try {
      const now = new Date().toISOString();
      if (modalProject) {
        const updatedProject = {
          ...projectData,
          owner: modalProject.owner || modalProject.createdBy || userId,
          createdBy: modalProject.createdBy,
          createdAt: modalProject.createdAt,
          updatedAt: now,
          completedAt:
            projectData.status === "Completed"
              ? modalProject.completedAt ||
                (modalProject.status !== "Completed" ? now : undefined)
              : undefined,
        };
        await updateMutation.mutateAsync({
          id: modalProject.id,
          project: updatedProject,
        });
      } else {
        const newProject = {
          ...projectData,
          owner: userId,
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
          completedAt:
            projectData.status === "Completed" ? now : undefined,
        };
        await createMutation.mutateAsync(newProject);
      }

      setModalOpen(false);
    } catch (error) {
      setModalError(error.message);
    }
  }

  async function handleDelete(project) {
    setActionError("");

    try {
      const tasks = await queryClient.fetchQuery({
        queryKey: ["tasks"],
        queryFn: ({ signal }) => getTasks(signal),
      });
      const projectTasks = tasks.filter(
        (task) => String(task.projectId) === String(project.id),
      );

      if (projectTasks.length > 0) {
        setActionError(
          `Couldn’t delete "${project.title || project.name}": delete or move its tasks first.`,
        );
        return;
      }

      if (!window.confirm(`Delete "${project.title || project.name}"? This cannot be undone.`)) {
        return;
      }

      await deleteMutation.mutateAsync(project.id);
    } catch (error) {
      setActionError(
        `Couldn’t delete "${project.title || project.name}": ${error.message}`,
      );
    }
  }

  return (
    <section
      className="mt-8 rounded-2xl border border-[#6B352A]/15 bg-white p-5 md:p-6"
      id="projects"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">Projects</h2>
          <p className="mt-1 text-sm">Create and manage your team projects.</p>
        </div>
        <button
          className="rounded-full bg-[#6B352A] px-5 py-2 font-semibold text-[#FFF1A6]"
          onClick={openCreateModal}
          type="button"
        >
          Create project
        </button>
      </div>

        {projectsQuery.isError ? (
          <div className="mt-5 rounded-xl border border-red-300 p-4">
            <p role="alert">
              Couldn’t load projects: {projectsQuery.error.message}
            </p>
            <button
              className="mt-3 font-semibold underline underline-offset-2"
              onClick={() => projectsQuery.refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : usersQuery.isError ? (
          <p className="mt-5 text-red-700" role="alert">
            Couldn’t load users for project filtering: {usersQuery.error.message}
          </p>
        ) : projectsQuery.isPending || usersQuery.isPending ? (
          <div className="mt-5">
            <LoadingState label="Loading projects…" />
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
                Filter projects
                <input
                  className="mt-2 w-full rounded-xl border border-[#6B352A]/30 px-4 py-3 font-normal outline-none focus:border-[#6B352A]"
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Search any project field"
                  type="search"
                  value={filter}
                />
              </label>
              <label className="block text-sm font-semibold">
                Filter by user with project access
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
              <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#6B352A]/15 text-[#6B352A]/70">
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Title
                    </th>
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Owner
                    </th>
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Members
                    </th>
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Due date
                    </th>
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Created at
                    </th>
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Updated at
                    </th>
                    <th className="px-3 py-3 font-semibold" scope="col">
                      Completed at
                    </th>
                    <th className="px-3 py-3 text-right font-semibold" scope="col">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#6B352A]/10">
                  {filteredProjects.map((project) => (
                    <tr key={project.id}>
                      <th className="px-3 py-4 font-medium" scope="row">
                        <Link
                          className="font-semibold underline decoration-[#6B352A]/30 underline-offset-4 hover:decoration-[#6B352A]"
                          href={`/project/${encodeURIComponent(String(project.id))}`}
                        >
                          {project.title || project.name}
                        </Link>
                        {project.description && (
                          <p className="mt-1 max-w-md truncate font-normal text-[#6B352A]/70">
                            {project.description}
                          </p>
                        )}
                      </th>
                      <td className="px-3 py-4">
                        <span
                          title={project.owner || project.createdBy || userId}
                        >
                          {formatUserId(
                            project.owner || project.createdBy || userId,
                            userId,
                            users,
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        {project.members?.length
                          ? project.members
                              .map((member) =>
                                formatUserId(member, userId, users),
                              )
                              .join(", ")
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4">
                        {project.dueDate || "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4">
                        {formatDate(project.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4">
                        {formatDate(project.updatedAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4">
                        {formatDate(project.completedAt)}
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            className="font-semibold underline underline-offset-2 disabled:opacity-50"
                            disabled={followMutation.isPending}
                            onClick={() =>
                              followMutation.mutate({
                                id: project.id,
                                following: !project.followers?.includes(userId),
                              })
                            }
                            type="button"
                          >
                            {project.followers?.includes(userId)
                              ? "Unfollow"
                              : "Follow"}
                          </button>
                          <button
                            className="font-semibold underline underline-offset-2"
                            onClick={() => openEditModal(project)}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="font-semibold text-red-700 underline underline-offset-2"
                            onClick={() => handleDelete(project)}
                            type="button"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredProjects.length === 0 && (
                    <tr>
                      <td className="px-3 py-8 text-center" colSpan={8}>
                        {projects.length === 0
                          ? "No projects yet. Create one to get started."
                          : "No projects match this filter."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
          </>
        )}

      {modalOpen && (
        <ProjectModal
          error={modalError}
          onClose={closeModal}
          onSave={handleSave}
          project={modalProject}
          saving={saving}
        />
      )}
    </section>
  );
}

export default ProjectsManager;
