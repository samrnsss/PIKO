import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./useAuth";

import { API_URL, apiFetch } from "../lib/api";
import { normalizeProject, projectUpdate } from "../lib/projectStatus";

const DataContext = createContext();

function getStorageKey(email) {
    return `piko_data_${encodeURIComponent(email.toLowerCase())}`;
}

const emptyData = {
    activity: {},
    tasks: [],
    goals: [],
    habits: [],
    topics: [],
    projects: [],
    notes: []
};

export function DataProvider({ children }) {
    const { user } = useAuth();

    const requestController = useRef(null);
    const [dataError, setDataError] = useState("");

    // Only activity is local. MongoDB resource arrays always come from the API.
    const [data, setData] = useState(() => {
        try {
            const saved = localStorage.getItem(`piko_activity_${user.id}`);
            const legacy = localStorage.getItem(getStorageKey(user.email));
            const activity = saved ? JSON.parse(saved) : (legacy ? JSON.parse(legacy).activity : {});
            return { ...emptyData, activity: activity && typeof activity === "object" && !Array.isArray(activity) ? activity : {} };
        } catch {
            return emptyData;
        }
    });

    useEffect(() => {
        const controller = new AbortController();
        requestController.current = controller;
        return () => controller.abort();
    }, []);

    const request = useCallback(async (url, options = {}) => {
        try {
            const response = await apiFetch(url, { ...options, signal: requestController.current?.signal });
            setDataError("");
            return response;
        } catch (error) {
            if (error.name !== "AbortError" && error.status !== 401) setDataError(error.message);
            throw error;
        }
    }, []);

    useEffect(() => {
        try {
            localStorage.setItem(`piko_activity_${user.id}`, JSON.stringify(data.activity));
        } catch { /* Browser storage is optional; API persistence still works. */ }
    }, [data.activity, user.id]);

    // =========================
    // ACTIVITY
    // =========================

    function recordActivity() {
        const today =
            new Date().toISOString().split("T")[0];

        setData((prev) => ({
            ...prev,
            activity: {
                ...prev.activity,
                [today]:
                    (prev.activity[today] || 0) + 1
            }
        }));
    }

// Load tasks from MongoDB
useEffect(() => {
    if (!user?.id) {
        return;
    }

    async function loadTasks() {
        try {
            const response = await request(
                `${API_URL}/tasks`
            );

            const tasksFromDatabase = await response.json();

            if (!response.ok) {
                console.error("Failed to load tasks:", tasksFromDatabase);
                return;
            }

            const formattedTasks = tasksFromDatabase.map((task) => ({
                ...task,
                id: task._id
            }));

            setData((prev) => ({
                ...prev,
                tasks: formattedTasks
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Load tasks error:", error);
        }
    }

    loadTasks();
}, [user?.id, request]);


// CREATE TASK
async function addTask(task) {
    try {
        const response = await request(`${API_URL}/tasks`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                text: task.text,
                priority: task.priority,
                dueDate: task.dueDate,

            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Create task failed:", data);
            return;
        }

        const newTask = {
            ...data.task,
            id: data.task._id
        };

        setData((prev) => ({
            ...prev,
            tasks: [newTask, ...prev.tasks]
        }));
    } catch (error) {
        if (error.name === "AbortError") return;
        console.error("Create task error:", error);
    }
}


// UPDATE TASK
async function updateTask(id, updatedTask) {
    try {
        const response = await request(`${API_URL}/tasks/${id}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                text: updatedTask.text,
                priority: updatedTask.priority,
                dueDate: updatedTask.dueDate,

            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Update task failed:", data);
            return;
        }

        const updated = {
            ...data.task,
            id: data.task._id
        };

        setData((prev) => ({
            ...prev,
            tasks: prev.tasks.map((task) =>
                task.id === id ? updated : task
            )
        }));
    } catch (error) {
        if (error.name === "AbortError") return;
        console.error("Update task error:", error);
    }
}


// TOGGLE TASK
async function toggleTask(id) {
    try {
        const response = await request(
            `${API_URL}/tasks/${id}/toggle`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({})
            }
        );

        const data = await response.json();

        if (!response.ok) {
            console.error("Toggle task failed:", data);
            return;
        }

        const updated = {
            ...data.task,
            id: data.task._id
        };

        setData((prev) => ({
            ...prev,
            tasks: prev.tasks.map((task) =>
                task.id === id ? updated : task
            )
        }));
    } catch (error) {
        if (error.name === "AbortError") return;
        console.error("Toggle task error:", error);
    }
}


// DELETE TASK
async function deleteTask(id) {
    try {
        const response = await request(
            `${API_URL}/tasks/${id}`,
            {
                method: "DELETE"
            }
        );

        const data = await response.json();

        if (!response.ok) {
            console.error("Delete task failed:", data);
            return;
        }

        setData((prev) => ({
            ...prev,
            tasks: prev.tasks.filter(
                (task) => task.id !== id
            )
        }));
    } catch (error) {
        if (error.name === "AbortError") return;
        console.error("Delete task error:", error);
    }
}

    // =========================
    // GOALS
    // =========================

    //load goals from MongoDB
    useEffect(() => {
        if (!user?.id) {
            return;
        }
        async function loadGoals() {
            try {
                const response = await request(
                    `${API_URL}/goals`
                );
                const goalsFromDatabase = await response.json();

                if (!response.ok) {
                    console.error("Failed to load goals:", goalsFromDatabase);
                    return;
                }
                const formattedGoals = goalsFromDatabase.map((goal) => ({
                    ...goal,
                    id: goal._id
                }));

                setData((prev) => ({
                    ...prev,
                    goals: formattedGoals
                }));
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Load goals error:", error);
            }
        }

        loadGoals();
    }, [user?.id, request]);

    // CREATE GOAL
    async function addGoal(goal) {
        try {
            const response = await request(
                `${API_URL}/goals`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        text: goal.text,
                        dueDate: goal.dueDate,

                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Add goal failed:", data);
                return;
            }

            const newGoal = {
                ...data.goal,
                id: data.goal._id
            };

            setData((prev) => ({
                ...prev,
                goals: [newGoal, ...prev.goals]
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Add goal error:", error);
        }
    }

    // UPDATE GOAL
    async function updateGoal(id, updatedGoal) {
        try {
            const response = await request(
                `${API_URL}/goals/${id}`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        text: updatedGoal.text,
                        dueDate: updatedGoal.dueDate,

                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Update goal failed:", data);
                return;
            }

            const updated = {
                ...data.goal,
                id: data.goal._id
            };

            setData((prev) => ({
                ...prev,
                goals: prev.goals.map((goal) =>
                    goal.id === id ? updated : goal
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Update goal error:", error);
        }
    }

    //toggle goal

    async function toggleGoal(id) {
        try {
            const response = await request(
                `${API_URL}/goals/${id}/toggle`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                },
                body: JSON.stringify({})
            }
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Toggle goal failed:", data);
                return;
            }

            const updated = {
                ...data.goal,
                id: data.goal._id
            };

            setData((prev) => ({
                ...prev,
                goals: prev.goals.map((goal) =>
                    goal.id === id ? updated : goal
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Toggle goal error:", error);
        }
    }

    //delete goal
    async function deleteGoal(id) {
        try {
            const response = await request(
                `${API_URL}/goals/${id}`,
                {
                    method: "DELETE"
                }
            );
            const data = await response.json();

            if (!response.ok) {
                console.error("Delete goal failed:", data);
                return;
            }

            setData((prev) => ({
                ...prev,
                goals: prev.goals.filter(
                    (goal) => goal.id !== id
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Delete goal error:", error);
        }
    }

    // /loads topics from mongoDB
    useEffect(() => {
        if (!user?.id)
            return;

        async function loadTopics() {
            try {
                const response = await request(
                    `${API_URL}/topics`
                );

                const topicsFromDatabase = await response.json();

                if (!response.ok) {
                    console.error("Failed to load topics:", topicsFromDatabase);
                    return;
                }

                const formattedTopics = topicsFromDatabase.map((topic) => ({
                    ...topic,
                    id: topic._id
                }));

                setData((prev) => ({
                    ...prev,
                    topics: formattedTopics
                }));
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Load topics error:", error);
            }
        }
        loadTopics();
    }, [user?.id, request]);

    // HABITS

    //load habits from mongoDB
    useEffect(() => {
        if (!user?.id) {
            return;
        }
        async function loadHabits() {
            try {
                const response = await request(
                    `${API_URL}/habits`
                );
                const habitsFromDatabase = await response.json();

                if (!response.ok) {
                    console.error("Failed to load habits:", habitsFromDatabase);
                    return;
                }
                const formattedHabits = habitsFromDatabase.map((habit) => ({
                    ...habit,
                    id: habit._id
                }));
                setData((prev) => ({
                    ...prev,
                    habits: formattedHabits
                }));
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Load habits error:", error);
            }
        }
        loadHabits();
    }, [user?.id, request]);

    //create habit

    async function addHabit(habit) {
        try {
            const response = await request(`${API_URL}/habits`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: habit,

                })
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Create a habit failed:", data);
                return;
            }

            const newHabit = {
                ...data.habit,
                id: data.habit._id
            };

            setData((prev) => ({
                ...prev,
                habits: [...prev.habits, newHabit]
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Create a habit error:", error);
        }
    }

    //update habit
    async function updateHabit(id, updatedHabit) {
        try {
            const response = await request(`${API_URL}/habits/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: updatedHabit.name,

                })
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Update habit failed:", data);
                return;
            }

            const updated = {
                ...data.habit,
                id: data.habit._id
            };

            setData((prev) => ({
                ...prev,
                habits: prev.habits.map((habit) =>
                    habit.id === id
                        ? updated
                        : habit
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Update habit error:", error);
        }
    }


    //toggle habit
    async function toggleHabit(id) {
        try {
            const response = await request(`${API_URL}/habits/${id}/toggle`,
                {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({})
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Toggle habit failed:", data);
                return;
            }

            const updated = {
                ...data.habit,
                id: data.habit._id
            };

            setData((prev) => ({
                ...prev,
                habits: prev.habits.map((habit) =>
                    habit.id === id? updated : habit
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Toggle habit error:", error);
        }
    }

    //delete habit
    async function deleteHabit(id) {
        try {
            const response = await request(
                `${API_URL}/habits/${id}`,
                {
                method: "DELETE"
                }
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Delete habit failed:", data);
                return;
            }
            setData((prev) => ({
                ...prev,
                habits: prev.habits.filter(
                    (habit) => habit.id !== id
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Delete habit error:", error);
        }
    }

    // =========================
    // LEARNING
    // =========================

    async function addTopic(topic) {
        try {
            const response = await request(`${API_URL}/topics`, {
                method: "POST",
                headers: {"Content-type": "application/json"},
                body: JSON.stringify({
                    name: typeof topic === "string" ? topic : topic.name,

                })
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Add topic failed:", data);
                return;
            }

            const newTopic = {
                ...data.topic,
                id: data.topic._id
            };

            setData((prev) => ({
                ...prev,
                topics: [...prev.topics, newTopic]
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Add topic error:", error);
        }
    }

    async function updateTopic(id, updatedTopic) {
        try {
            const response = await request(`${API_URL}/topics/${id}`, {
                method: "PUT",
                headers: {"Content-type": "application/json"},
                body: JSON.stringify({
                    name: updatedTopic.name,

                })
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Update topic failed:", data);
                return;
            }

            const updated = {
                ...data.topic,
                id: data.topic._id
            };

            setData((prev) => ({
                ...prev,
                topics: prev.topics.map((topic) =>
                    topic.id === id
                        ? updated
                        : topic
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Update topic error:", error);
        }
    }

    async function toggleTopic(id) {
        try {
            const response = await request(`${API_URL}/topics/${id}/toggle`, {
                method: "PATCH",
                headers: {"Content-type": "application/json"},
                body: JSON.stringify({})
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Toggle topic failed:", data);
                return;
            }

            const updated = {
                ...data.topic,
                id: data.topic._id
            };

            setData((prev) => ({
                ...prev,
                topics: prev.topics.map((topic) =>
                    topic.id === id
                        ? updated
                        : topic
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Toggle topic error:", error);
        }
    }

    async function deleteTopic(id) {
        try {
            const response = await request(
                `${API_URL}/topics/${id}`,
                {
                    method: "DELETE"
                }
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Delete topic failed:", data);
                return;
            }

            setData((prev) => ({
                ...prev,
                topics: prev.topics.filter(
                    (topic) => topic.id !== id
                )
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Delete topic error:", error);
        }
    }

    // =========================
    // PROJECTS
    // =========================

        // LOAD PROJECTS FROM MONGODB
        useEffect(() => {
            if (!user?.id) return;

            async function loadProjects() {
                try {
                    const response = await request(
                        `${API_URL}/projects`
                    );

                    const result = await response.json();

                    if (!response.ok) {
                        console.error("Failed to load projects:", result);
                        return;
                    }

                    const formattedProjects = result.map((project) => ({
                        ...normalizeProject(project),
                        id: project._id,
                    }));

                    setData((prev) => ({
                        ...prev,
                        projects: formattedProjects,
                    }));
                } catch (error) {
                    if (error.name === "AbortError") return;
                    console.error("Load projects error:", error);
                }
            }

            loadProjects();
        }, [user?.id, request]);

        // ADD PROJECT
        async function addProject(project) {
            if (!user?.id) return;

            try {
                const response = await request(`${API_URL}/projects`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({

                        name: project.name,
                        description: project.description || "",
                        dueDate: project.dueDate || "",
                        status: project.status || "Not Started",
                        completed: false,
                    }),
                });

                const result = await response.json();

                if (!response.ok) {
                    console.error("Add project failed:", result);
                    return;
                }

                const newProject = {
                    ...normalizeProject(result),
                    id: result._id,
                };

                setData((prev) => ({
                    ...prev,
                    projects: [...prev.projects, newProject],
                }));
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Add project error:", error);
            }
        }

        // UPDATE PROJECT
        async function updateProject(id, updates) {
            if (!user?.id) return false;

            const currentProject = data.projects.find(
                (project) => project.id === id
            );

            if (!currentProject) {
                console.error("Project not found:", id);
                return false;
            }

            const nextProject = projectUpdate(currentProject, updates);

            try {
                const response = await request(`${API_URL}/projects/${id}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({

                        name: updates.name ?? currentProject.name,
                        description:
                            updates.description ?? currentProject.description ?? "",
                        dueDate: updates.dueDate ?? currentProject.dueDate ?? "",
                        status: nextProject.status,
                        completed: nextProject.completed,
                    }),
                });

                const result = await response.json();

                if (!response.ok) {
                    console.error("Update project failed:", result);
                    return false;
                }

                const updatedProject = {
                    ...normalizeProject(result),
                    id: result._id,
                };

                setData((prev) => ({
                    ...prev,
                    projects: prev.projects.map((project) =>
                        project.id === id ? updatedProject : project
                    ),
                }));

                return true;
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Update project error:", error);
                return false;
            }
        }

        // DELETE PROJECT
        async function deleteProject(id) {
            if (!user?.id) return;

            try {
                const response = await request(
                    `${API_URL}/projects/${id}`,
                    { method: "DELETE" }
                );

                const result = await response.json();

                if (!response.ok) {
                    console.error("Delete project failed:", result);
                    return;
                }

                setData((prev) => ({
                    ...prev,
                    projects: prev.projects.filter(
                        (project) => project.id !== id
                    ),
                }));
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Delete project error:", error);
            }
        }

        // UPDATE PROJECT STATUS
        async function updateProjectStatus(id, status) {
            return await updateProject(id, { status });
        }

        // TOGGLE PROJECT COMPLETION
        async function toggleProject(id) {
            const project = data.projects.find(
                (project) => project.id === id
            );

            if (!project) return;

            return await updateProject(id, {
                completed: !project.completed,
            });
        }
    // =========================
    // NOTES
    // =========================

    //load notes from mongodb
    useEffect(() => {
        if(!user?.id) {
            return;
        }

        async function loadNotes() {
            try {
                const response = await request(
                    `${API_URL}/notes`
                );

                const notesFromDatabase = await response.json();

                if(!response.ok) {
                    console.error(
                        "Failed to load notes:",
                        notesFromDatabase
                    );
                    return;
                }

                const formattedNotes = notesFromDatabase.map((note) => ({
                    ...note,
                    id: note._id,
                }));

                setData((prev) => ({
                    ...prev,
                    notes: formattedNotes
                }));
            } catch (error) {
                if (error.name === "AbortError") return;
                console.error("Error loading notes:", error);
            }
        }

        loadNotes();
    }, [user?.id, request]);


    async function addNote(note) {
        if(!user?.id) {
            console.error("Cannot add note: user is not logged in.");
            return;
        }

        try {
            const response = await request(`${API_URL}/notes`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({

                    title : note.title,
                    content: note.content,
                }),
            });

            const data = await response.json();

            if(!response.ok) {
                console.error("Add note failed:", data);
                return;
            }
            const newNote = {
                ...data,
                id: data._id,
            };

            setData((prev) => ({
                ...prev,
                notes: [newNote, ...prev.notes],
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Error adding note:", error);
        }
    }

    async function updateNote(id, updatedNote) {
        if (!user?.id) {
            console.error("Cannot update note: user is not logged in.");
            return;
        }

        try {
            const response = await request(`${API_URL}/notes/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({

                    title: updatedNote.title,
                    content: updatedNote.content,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Update note failed:", data);
                return;
            }

            const updated = {
                ...data,
                id: data._id,
            };

            setData((prev) => ({
                ...prev,
                notes: prev.notes.map((note) =>
                    note.id === id ? updated : note
                ),
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Update note error:", error);
        }
    }

    async function deleteNote(id) {
        if (!user?.id) {
            console.error("Cannot delete note: user is not logged in.");
            return;
        }

        try {
            const response = await request(`${API_URL}/notes/${id}`, {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({}),
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Delete note failed:", data);
                return;
            }

            setData((prev) => ({
                ...prev,
                notes: prev.notes.filter((note) => note.id !== id),
            }));
        } catch (error) {
            if (error.name === "AbortError") return;
            console.error("Delete note error:", error);
        }
    }


    return (
        <DataContext.Provider
            value={{
                activity: data.activity,
                recordActivity,

                tasks: data.tasks,
                addTask,
                toggleTask,
                deleteTask,
                updateTask,

                goals: data.goals,
                addGoal,
                updateGoal,
                toggleGoal,
                deleteGoal,

                habits: data.habits,
                addHabit,
                updateHabit,
                toggleHabit,
                deleteHabit,

                topics: data.topics,
                addTopic,
                updateTopic,
                toggleTopic,
                deleteTopic,

                projects: data.projects,
                addProject,
                updateProject,
                deleteProject,
                updateProjectStatus,
                toggleProject,

                notes: data.notes,
                addNote,
                updateNote,
                deleteNote
            }}
        >
            {dataError && <p role="alert">{dataError}</p>}
            {children}
        </DataContext.Provider>
    );
}

export default DataContext;
