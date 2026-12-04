import "../auth.css";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";

function Signup() {
    const { signup, authPending } = useAuth();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [contactNumber, setContactNumber] = useState("");
    const [registered, setRegistered] = useState(false);
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");

    async function handleSubmit(e) {
        e.preventDefault();

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }
        if (!name.trim() || !/^\+[1-9]\d{7,14}$/.test(contactNumber.replace(/[\s()-]/g, ''))) {
            setError("Enter your full name and an international contact number, such as +919876543210.");
            return;
        }

        const result = await signup(name, email, contactNumber, password, confirmPassword);

        if (!result.success) {
            setError(result.message);
            return;
        }

        setError("");
        setPassword("");
        setConfirmPassword("");
        setRegistered(true);
    }

    return (
        <div className="auth-page">
            <div className="auth-card">
                <h1>Create your PIKO account</h1>
                <p className="auth-subtitle">
                    Start organizing your personal workspace.
                </p>

                {registered ? <div role="status"><h2>Check your inbox</h2><p>Verify your email using the link we sent, then sign in to your workspace.</p><Link to="/verify-email">Resend verification email</Link></div> : <form onSubmit={handleSubmit}>
                    <label htmlFor="signup-name">Full name</label>
                    <input
                        id="signup-name"
                        maxLength={100}
                        autoComplete="name"
                        type="text"
                        placeholder="Enter your name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                    />

                    <label htmlFor="signup-email">Email address</label>
                    <input
                        id="signup-email"
                        autoComplete="email"
                        type="email"
                        placeholder="Enter your email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />

                    <label htmlFor="signup-phone">Contact number</label>
                    <input id="signup-phone" type="tel" autoComplete="tel" placeholder="+919876543210" maxLength={32}
                        value={contactNumber} onChange={e => setContactNumber(e.target.value)} required />
                    <small>Include your country code. Phone verification is not enabled.</small>

                    <label htmlFor="signup-password">Password</label>
                    <input
                        id="signup-password"
                        autoComplete="new-password"
                        type="password"
                        placeholder="At least 12 characters"
                        minLength={12}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />

                    <label htmlFor="signup-confirm">Confirm Password</label>
                    <input
                        id="signup-confirm"
                        autoComplete="new-password"
                        type="password"
                        placeholder="Confirm your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                    />

                    {error && <p className="auth-error">{error}</p>}

                    <button type="submit" disabled={authPending}>Create Account</button>
                </form>}
                {!registered && <p className="auth-switch"><Link to="/verify-email">Need a verification email?</Link></p>}

                <p className="auth-switch">
                    Already have an account?{" "}
                    <Link to="/login">Login</Link>
                </p>
            </div>
        </div>
    );
}

export default Signup;
