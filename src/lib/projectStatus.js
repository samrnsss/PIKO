// Support older records whose completion checkbox and status disagree, without a migration.
export function normalizeProject(project) {
    const completed = project.completed === true || project.status?.toLowerCase() === "completed";
    const status = completed ? "Completed"
        : project.status?.toLowerCase() === "in progress" ? "In Progress" : "Not Started";
    return { ...project, status, completed };
}

export function projectUpdate(current, updates) {
    const merged = { ...current, ...updates };
    if (updates.status !== undefined) {
        merged.completed = updates.status.toLowerCase() === "completed";
    } else if (updates.completed !== undefined) {
        merged.status = updates.completed ? "Completed"
            : current.status === "Completed" ? "In Progress" : current.status;
    }
    return normalizeProject(merged);
}
