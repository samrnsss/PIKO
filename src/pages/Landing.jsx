import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import Card from "../components/Card";
import ProgressBar from "../components/ProgressBar";
import { Mascot } from "page-mascot";
import "./Landing.css";

const features = [
    ["01", "Dashboard", "See your progress, activity and upcoming deadlines in one personal overview."],
    ["02", "Tasks", "Make room for what matters. Organise your to-dos, priorities and due dates."],
    ["03", "Goals", "Give your ambitions a home and track the goals you’re working towards."],
    ["04", "Habits", "Keep your everyday habits in view and mark each small step forward."],
    ["05", "Projects", "Bring your projects together, from not started to in progress to complete."],
    ["06", "Learning", "Keep track of the topics you’re exploring and what you’ve completed."],
    ["07", "Notes", "Capture ideas, thoughts and useful details before they slip away."],
];

function DashboardPreview() {
    return (
        <figure className="landing-preview" aria-label="Illustrative PIKO dashboard preview with sample data">
            <figcaption><strong>PIKO <span>/ Personal dashboard</span></strong><span>Sample workspace</span></figcaption>
            <div className="landing-preview-body">
                <div className="landing-preview-heading">
                    <div><p>A LITTLE CLARITY, EVERY DAY</p><h2>Your day, at a glance.</h2>
                    </div>
                <span aria-hidden="true">
                    <Mascot
                        directions="/mascots/koala-directions.webp"
                        reactions="/mascots/koala-reactions.webp"
                        size={50}
                        label= "PIKO Mascot"
                    />
                    </span>
                </div>
                <div className="landing-preview-stats">
                    <Card title="Tasks" value="3" description="Tasks remaining" />
                    <Card title="Goals" value="2" description="Active goals" />
                    <Card title="Projects" value="1" description="Projects you're building" />
                </div>
                <div className="landing-preview-panels">
                    <div><h3>Your Progress</h3><ProgressBar label="Tasks" progress={60} /><ProgressBar label="Habits" progress={75} /><ProgressBar label="Learning" progress={40} /></div>
                    <div><h3>Today’s Focus</h3><p><span aria-hidden="true">○</span> Plan the week ahead</p><p><span aria-hidden="true">○</span> Read a chapter</p><p><span aria-hidden="true">○</span> Make time for your project</p><small>One step at a time.</small></div>
                </div>
            </div>
        </figure>
    );
}

export default function Landing() {
    const { user, authLoading, authError, retryAuth } = useAuth();
    const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
    useEffect(() => {
        document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
        localStorage.setItem("theme", dark ? "dark" : "light");
    }, [dark]);

    if (authLoading) return <p className="landing-session" role="status">Checking your session…</p>;
    if (authError) return <div className="landing-session" role="alert"><p>{authError}</p><button onClick={retryAuth}>Retry</button></div>;
    if (user) return <Navigate to="/dashboard" replace />;

    return (
        <div className="landing-page">
            <a className="landing-skip" href="#landing-main">Skip to content</a>
            <header className="landing-nav landing-container">
                <Link className="landing-brand" to="/" aria-label="PIKO home">
                PIKO
                    <span aria-hidden="true">
                    <Mascot
                        directions="/mascots/koala-directions.webp"
                        reactions="/mascots/koala-reactions.webp"
                        size={50}
                        label= "PIKO Mascot"
                    />
                    </span>
                </Link>
                <nav aria-label="Public navigation"><a href="#features">Features</a><a href="#about">About</a></nav>
                <div className="landing-nav-actions">
                    <button className="landing-theme" onClick={() => setDark(value => !value)} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>{dark ? "☀" : "☾"}</button>
                    <Link to="/login">Log In</Link><Link className="landing-button" to="/signup">Get Started <span aria-hidden="true">↗</span></Link>
                </div>
            </header>
            <main id="landing-main">
                <section className="landing-hero landing-container">
                    <p className="landing-eyebrow"><span /> YOUR SPACE. YOUR PACE.</p>
                    <div className="landing-mascot-stage">
                        <span className="landing-mascot-wordmark" aria-hidden="true">PIKO</span>
                        <div className="landing-mascot-float">
                            <Mascot
                                directions="/mascots/koala-directions.webp"
                                reactions="/mascots/koala-reactions.webp"
                                size={280}
                                label="PIKO Mascot"
                                className="landing-mascot-character"
                            />
                            <div className="landing-mascot-static" role="img" aria-label="PIKO Mascot" />
                        </div>
                    </div>
                    <h1>Your life, organised<br /> <em>in one place.</em></h1>
                    <p className="landing-intro">A personal workspace to manage your tasks, build better habits, track your goals, organise your projects and keep your ideas in one place.</p>
                    <div className="landing-hero-actions">
                        <Link className="landing-button" to="/signup">Get Started <span aria-hidden="true">
                            </span></Link>
                            <a className="landing-button landing-button-secondary" href="#features">Explore PIKO <span aria-hidden="true">↓</span>
                            </a>
                    </div>
                    <p className="landing-hero-note">Less scattered. More intentional.</p>
                    <DashboardPreview />
                </section>
                <section id="features" className="landing-features landing-container">
                    <div className="landing-section-heading"><p className="landing-eyebrow">A PLACE FOR EVERY PART OF YOUR DAY</p><h2>Everything connected.<br />Nothing overwhelming.</h2><p>Seven simple tools. One workspace that’s entirely yours.</p></div>
                    <div className="landing-feature-grid">{features.map(([number, title, description]) => <article className="landing-feature" key={title}><span className="landing-feature-number">{number}</span><h3>{title}</h3><p>{description}</p></article>)}</div>
                </section>
                <section id="about" className="landing-about landing-container">
                    <div><p className="landing-eyebrow">PERSONAL BY DESIGN</p><h2>A workspace for your life.<br />Not everyone else’s.</h2></div>
                    <div><p>PIKO brings the things you want to do, learn and remember into one calm place. Start with a task. Build a habit. Make progress on a project that matters to you.</p><p>Your account has its own workspace. Your tasks, goals, habits, projects, learning and notes are associated with your account, and access requires signing in. Other users’ workspaces are kept separate.</p><Link to="/signup">Make space for what matters <span aria-hidden="true">↗</span></Link></div>
                </section>
                <section className="landing-final landing-container"><span aria-hidden="true">
                    <Mascot
                        directions="/mascots/koala-directions.webp"
                        reactions="/mascots/koala-reactions.webp"
                        size={50}
                        label= "PIKO Mascot"
                    />
                    </span>
                    <h2>Start building a more organised life.</h2><p>A little structure. A little focus. A space to make it happen.</p><Link className="landing-button" to="/signup">Create your free PIKO workspace <span aria-hidden="true">↗</span></Link></section>
            </main>
            <footer className="landing-footer landing-container"><div><Link className="landing-brand" to="/">PIKO</Link><p>Your life, organised in one place.</p></div><nav aria-label="Footer navigation"><a href="#features">Features</a><a href="#about">About</a><Link to="/login">Log In</Link><Link to="/signup">Sign Up</Link></nav><small>Make room for what matters.</small></footer>
        </div>
    );
}
