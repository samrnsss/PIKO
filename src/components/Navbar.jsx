import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import LiveDataTime from "./LiveDataTime";

function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

function Navbar({ searchOpen, setSearchOpen, showGreeting }) {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout, authPending } = useAuth();
    const [greeting, setGreeting] = useState(getGreeting);
    const logoutDialog = useRef(null);
    const cancelLogoutButton = useRef(null);
    const logoutButton = useRef(null);
    const logoutInFlight = useRef(false);
    const [logoutError, setLogoutError] = useState("");

    function openLogoutDialog() {
        setLogoutError("");
        logoutDialog.current.showModal();
        cancelLogoutButton.current.focus();
    }

    function closeLogoutDialog() {
        if (!logoutInFlight.current) logoutDialog.current.close();
    }

    useEffect(() => {
        const updateGreeting = () => setGreeting(getGreeting());
        const timer = setInterval(updateGreeting, 1000);
        window.addEventListener("focus", updateGreeting);
        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", updateGreeting);
        };
    }, []);

    const [darkMode, setDarkMode] = useState(() => {
        return localStorage.getItem("theme") === "dark";
    });

    useEffect(() => {
        document.documentElement.setAttribute(
            "data-theme",
            darkMode ? "dark" : "light"
        );

        localStorage.setItem("theme", darkMode ? "dark" : "light");
    }, [darkMode]);

    async function handleLogout() {
        if (logoutInFlight.current || authPending) return;
        logoutInFlight.current = true;
        setLogoutError("");
        try {
            const result = await logout();
            if (!result.success) {
                setLogoutError(result.message || "Logout failed. Please try again.");
                return;
            }
            setSearchOpen(false);
            navigate("/login");
        } catch {
            setLogoutError("Logout failed. Please try again.");
        } finally {
            logoutInFlight.current = false;
        }
    }

    const menuItems = [
        { name: "Dashboard", path: "/dashboard" },
        { name: "Tasks", path: "/tasks" },
        { name: "Goals", path: "/goals" },
        { name: "Habits", path: "/habits" },
        { name: "Learning", path: "/learning" },
        { name: "Projects", path: "/projects" },
        { name: "Notes", path: "/notes" }
    ];

    return (
        <>
            <header className="navbar">
                <nav className="mobile-navigation" aria-label="Main navigation">
                    <div className="mobile-nav-links">
                        {menuItems.map((item) => (
                            <Link
                                key={item.path}
                                to={item.path}
                                onClick={() => {
                                    setSearchOpen(false);
                                }}
                                className={
                                    location.pathname === item.path
                                        ? "mobile-nav-link active"
                                        : "mobile-nav-link"
                                }
                            >
                                {item.name}
                            </Link>
                        ))}
                    </div>
                </nav>

                {user && (
                    <Link
                        to="/profile"
                        className="mobile-profile"
                        aria-label="Open profile"
                    >
                        <div className="profile-avatar">
                            {user?.name?.charAt(0).toUpperCase() || "U"}
                        </div>

                        <div className="mobile-profile-info">
                            <strong>{user.name}</strong>
                            <span>{user.email}</span>
                        </div>
                    </Link>
                )}

                <div className="navbar-actions">
                    <button
                        className="search-button"
                        onClick={() => setSearchOpen(!searchOpen)}
                        aria-label="Search"
                        title="Search"
                    >
                        🔍
                    </button>

                    <button
                        className="theme-toggle"
                        onClick={() => setDarkMode(!darkMode)}
                        aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                        title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                    >
                        {darkMode ? "☀️" : "🌙"}
                    </button>

                    <button
                        className="logout-button"
                        ref={logoutButton}
                        onClick={openLogoutDialog}
                        disabled={authPending}
                        aria-label="Logout"
                        title="Logout"
                    >
                        Logout
                    </button>
                </div>
            </header>

            <dialog
                ref={logoutDialog}
                className="logout-dialog"
                aria-labelledby="logout-dialog-title"
                aria-describedby="logout-dialog-description"
                aria-busy={authPending}
                onCancel={(event) => {
                    if (logoutInFlight.current) event.preventDefault();
                }}
                onClose={() => logoutButton.current?.focus()}
                onKeyDown={(event) => {
                    if (event.key !== "Tab") return;
                    const buttons = event.currentTarget.querySelectorAll("button:not(:disabled)");
                    if (!buttons.length) { event.preventDefault(); return; }
                    const first = buttons[0];
                    const last = buttons[buttons.length - 1];
                    if (event.shiftKey && document.activeElement === first) {
                        event.preventDefault();
                        last.focus();
                    } else if (!event.shiftKey && document.activeElement === last) {
                        event.preventDefault();
                        first.focus();
                    }
                }}
                onClick={(event) => {
                    if (event.target !== event.currentTarget) return;
                    const bounds = event.currentTarget.getBoundingClientRect();
                    if (event.clientX < bounds.left || event.clientX > bounds.right ||
                        event.clientY < bounds.top || event.clientY > bounds.bottom) closeLogoutDialog();
                }}
            >
                <h2 id="logout-dialog-title">Sign out of PIKO?</h2>
                <p id="logout-dialog-description">
                    Are you sure you want to log out of your account? You'll need to sign in again to access your workspace.
                </p>
                {logoutError && <p className="logout-dialog-error" role="alert">{logoutError}</p>}
                <div className="logout-dialog-actions">
                    <button type="button" ref={cancelLogoutButton} onClick={closeLogoutDialog} disabled={authPending}>Cancel</button>
                    <button type="button" className="logout-dialog-confirm" onClick={handleLogout} disabled={authPending}>
                        {authPending ? "Logging out…" : "Yes, Log Out"}
                    </button>
                </div>
            </dialog>

            {!searchOpen && showGreeting && (
                <div className="dashboard-heading">
                    <div className="mobile-greeting">
                        <h1>{greeting}, {user?.name || "User"}</h1>
                        <p>Here's your overview for today.</p>
                    </div>
                    <LiveDataTime />
                </div>
            )}
        </>
    );
}

export default Navbar;
