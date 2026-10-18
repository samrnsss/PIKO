import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";

function Navbar({ searchOpen, setSearchOpen, showGreeting }) {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuth();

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

    function handleLogout() {
        logout();
        setSearchOpen(false);
        navigate("/login");
    }

    const menuItems = [
        { name: "Dashboard", path: "/" },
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
                        onClick={handleLogout}
                        aria-label="Logout"
                        title="Logout"
                    >
                        Logout
                    </button>
                </div>
            </header>

            {!searchOpen && showGreeting && (
                <div className="mobile-greeting">
                    <h1>Good evening, {user?.name || "User"}</h1>
                    <p>Here's your overview for today.</p>
                </div>
            )}
        </>
    );
}

export default Navbar;