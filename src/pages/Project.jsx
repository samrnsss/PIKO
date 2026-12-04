import { useState, useContext, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import DataContext from "../context/DataContext";

function Projects() {
    const {
        projects,
        addProject,
        updateProject,
        deleteProject,
        toggleProject,
        updateProjectStatus,
        recordActivity,
    } = useContext(DataContext);

    const [searchParams] = useSearchParams();
    const selectedProjectId = searchParams.get("id");

    const [project, setProject] = useState("");
    const [description, setDescription] = useState("");
    const [dueDate, setDueDate] = useState("");

    // Editing state
    const [editingId, setEditingId] = useState(null);
    const [editName, setEditName] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [editDueDate, setEditDueDate] = useState("");
    const [editStatus, setEditStatus] = useState("Not Started");

    useEffect(() => {
        if (!selectedProjectId) return;

        const element = document.getElementById(
            `project-${selectedProjectId}`
        );

        if (element) {
            element.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });

            element.classList.add("search-highlight");

            const timer = setTimeout(() => {
                element.classList.remove("search-highlight");
            }, 2000);

            return () => clearTimeout(timer);
        }
    }, [selectedProjectId, projects]);

    // ADD PROJECT
    function handleAddProject() {
        if (!project.trim()) return;

        addProject({
            name: project.trim(),
            description: description.trim(),
            dueDate,
            status: "Not Started",
        });

        setProject("");
        setDescription("");
        setDueDate("");
    }

    // OPEN EDIT FORM
    function handleEditClick(item) {
        setEditingId(item.id);
        setEditName(item.name || "");
        setEditDescription(item.description || "");
        setEditDueDate(item.dueDate || "");
        setEditStatus(item.status || "Not Started");
    }

    // SAVE EDITED PROJECT
    async function handleSaveEdit(id) {
        if (!editName.trim()) {
            alert("Project name cannot be empty.");
            return;
        }

        const saved = await updateProject(id, {
            name: editName.trim(),
            description: editDescription.trim(),
            dueDate: editDueDate,
            status: editStatus,
        });

        if (saved) {
            setEditingId(null);
        } else {
            alert("Project could not be saved. Check the browser console.");
        }
    }

    // CANCEL EDITING
    function handleCancelEdit() {
        setEditingId(null);
        setEditName("");
        setEditDescription("");
        setEditDueDate("");
        setEditStatus("Not Started");
    }

    return (
        <div className="projects-page">
            <h1>Projects</h1>

            <p className="page-subtitle">
                Keep track of what you're building. Add your projects and
                mark them as completed when you're done.
            </p>

            {/* ADD PROJECT FORM */}
            <div className="project-input">
                <input
                    type="text"
                    value={project}
                    placeholder="Add a new project..."
                    onChange={(e) => setProject(e.target.value)}
                />

                <textarea
                    value={description}
                    placeholder="What is this project about?"
                    onChange={(e) => setDescription(e.target.value)}
                />

                <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                />

                <button onClick={handleAddProject}>
                    Add Project
                </button>
            </div>

            {/* PROJECT LIST */}
            <div className="project-list">
                {projects.map((item) => (
                    <div
                        className="project-item"
                        key={item.id}
                        id={`project-${item.id}`}
                    >
                        <div className="project-left">
                            <input
                                type="checkbox"
                                checked={Boolean(item.completed)}
                                onChange={async () => {
                                    const saved = await toggleProject(item.id);

                                    if (saved && !item.completed) {
                                        recordActivity();
                                    }
                                }}
                            />

                            <div className="project-info">
                                {editingId === item.id ? (
                                    /* EDIT FORM */
                                    <div className="project-edit-form">
                                        <input
                                            type="text"
                                            value={editName}
                                            placeholder="Project name"
                                            onChange={(e) =>
                                                setEditName(e.target.value)
                                            }
                                        />

                                        <textarea
                                            value={editDescription}
                                            placeholder="Project description"
                                            onChange={(e) =>
                                                setEditDescription(
                                                    e.target.value
                                                )
                                            }
                                        />

                                        <label>
                                            Due date
                                            <input
                                                type="date"
                                                value={editDueDate}
                                                onChange={(e) =>
                                                    setEditDueDate(
                                                        e.target.value
                                                    )
                                                }
                                            />
                                        </label>

                                        <label>
                                            Status
                                            <select
                                                value={editStatus}
                                                onChange={(e) =>
                                                    setEditStatus(
                                                        e.target.value
                                                    )
                                                }
                                            >
                                                <option value="Not Started">
                                                    Not Started
                                                </option>
                                                <option value="In Progress">
                                                    In Progress
                                                </option>
                                                <option value="Completed">
                                                    Completed
                                                </option>
                                            </select>
                                        </label>

                                        <div className="project-edit-actions">
                                            <button
                                                onClick={() =>
                                                    handleSaveEdit(item.id)
                                                }
                                            >
                                                Save
                                            </button>

                                            <button
                                                type="button"
                                                onClick={handleCancelEdit}
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    /* NORMAL PROJECT VIEW */
                                    <>
                                        <span
                                            className={
                                                item.completed
                                                    ? "completed"
                                                    : ""
                                            }
                                        >
                                            {item.name}
                                        </span>

                                        <p>{item.description}</p>

                                        {item.dueDate && (
                                            <p>
                                                Due: {item.dueDate}
                                            </p>
                                        )}

                                        <select
                                            value={
                                                item.status || "Not Started"
                                            }
                                            onChange={(e) =>
                                                updateProjectStatus(
                                                    item.id,
                                                    e.target.value
                                                )
                                            }
                                        >
                                            <option value="Not Started">
                                                Not Started
                                            </option>
                                            <option value="In Progress">
                                                In Progress
                                            </option>
                                            <option value="Completed">
                                                Completed
                                            </option>
                                        </select>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* ACTION BUTTONS */}
                        {editingId !== item.id && (
                            <div className="project-actions">
                                <button
                                    type="button"
                                    onClick={() => handleEditClick(item)}
                                >
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    className="delete-btn"
                                    onClick={() => deleteProject(item.id)}
                                >
                                    Delete
                                </button>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

export default Projects;
