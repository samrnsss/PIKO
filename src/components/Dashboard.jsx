import { useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ActivityGraph from "./ActivityGraph";
import ImportantDeadlines from "./ImportantDeadlines";
import DataContext from "../context/DataContext";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (value) => String(value).padStart(2, "0");
const dateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function Dashboard() {
    const { tasks = [], goals = [] } = useContext(DataContext);
    const todayKey = dateKey(new Date());
    const [month, setMonth] = useState(() => {
        const today = new Date();
        return new Date(today.getFullYear(), today.getMonth(), 1);
    });
    const [selectedDate, setSelectedDate] = useState(todayKey);

    const events = useMemo(() => [
        ...tasks.filter((task) => task.dueDate).map((task) => ({
            id: `task-${task.id}`, title: task.text, type: "Task", date: task.dueDate,
            completed: task.completed, priority: task.priority,
        })),
        ...goals.filter((goal) => goal.dueDate).map((goal) => ({
            id: `goal-${goal.id}`, title: goal.text, type: "Goal", date: goal.dueDate,
            completed: goal.completed,
        })),
    ], [tasks, goals]);

    const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - ((monthStart.getDay() + 6) % 7));
    const days = Array.from({ length: 42 }, (_, index) => {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + index);
        const key = dateKey(date);
        return {
            date,
            key,
            inMonth: date.getMonth() === month.getMonth(),
            events: events.filter((event) => event.date === key),
        };
    });
    const dayEvents = events.filter((event) => event.date === selectedDate);
    const selectedLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString(undefined, {
        weekday: "long", month: "long", day: "numeric",
    });

    function changeMonth(amount) {
        setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
    }

    function selectToday() {
        const today = new Date();
        setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
        setSelectedDate(dateKey(today));
    }

    return (
        <section className="dashboard dashboard-calendar">
            <ActivityGraph />
            <ImportantDeadlines />

            <div className="calendar-layout">
                <section className="calendar-card" aria-label="Calendar">
                    <div className="calendar-header">
                        <div>
                            <span className="dashboard-eyebrow">CALENDAR</span>
                            <h2>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
                        </div>
                        <div className="calendar-controls">
                            <button type="button" className="calendar-today" onClick={selectToday}>Today</button>
                            <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">‹</button>
                            <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">›</button>
                        </div>
                    </div>
                    <div className="calendar-grid calendar-weekdays">
                        {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
                    </div>
                    <div className="calendar-grid calendar-days">
                        {days.map((day) => (
                            <button
                                type="button"
                                key={day.key}
                                onClick={() => setSelectedDate(day.key)}
                                className={`calendar-day${day.inMonth ? "" : " outside-month"}${day.key === todayKey ? " is-today" : ""}${day.key === selectedDate ? " is-selected" : ""}`}
                                aria-label={`${day.date.toLocaleDateString()}, ${day.events.length} events`}
                                aria-pressed={day.key === selectedDate}
                            >
                                <span>{day.date.getDate()}</span>
                                <i className="calendar-dots" aria-hidden="true">
                                    {day.events.slice(0, 3).map((event) => <b key={event.id} className={event.type === "Goal" ? "goal-dot" : "task-dot"} />)}
                                </i>
                            </button>
                        ))}
                    </div>
                    <div className="calendar-legend">
                        <span><i className="task-dot" /> Task</span>
                        <span><i className="goal-dot" /> Goal</span>
                    </div>
                </section>

                <aside className="agenda-card" aria-live="polite">
                    <div className="agenda-header">
                        <div><span className="dashboard-eyebrow">DAY PLAN</span><h3>{selectedLabel}</h3></div>
                        <span className="agenda-count">{dayEvents.length}</span>
                    </div>
                    {dayEvents.length ? (
                        <div className="agenda-list">
                            {dayEvents.map((event) => (
                                <article className={`agenda-item${event.completed ? " agenda-completed" : ""}`} key={event.id}>
                                    <span className={`agenda-marker ${event.type === "Goal" ? "goal-marker" : "task-marker"}`} />
                                    <div><span className="agenda-type">{event.type}{event.priority ? ` · ${event.priority}` : ""}</span><p>{event.title}</p></div>
                                    {event.completed && <span className="agenda-check" aria-label="Completed">✓</span>}
                                </article>
                            ))}
                        </div>
                    ) : (
                        <div className="agenda-empty">
                            <span aria-hidden="true">✳</span>
                            <strong>Nothing planned</strong>
                            <p>A clear day is a good place to start.</p>
                            <Link to={`/tasks?date=${selectedDate}`}>Add a task <span>→</span></Link>
                        </div>
                    )}
                    <Link className="agenda-footer" to={`/tasks?date=${selectedDate}`}>View tasks for this day <span>→</span></Link>
                </aside>
            </div>

        </section>
    );
}

export default Dashboard;
