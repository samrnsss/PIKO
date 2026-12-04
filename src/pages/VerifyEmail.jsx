import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL, apiFetch } from '../lib/api';
import '../auth.css';

export default function VerifyEmail() {
    const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const [verified, setVerified] = useState(false);
    const inFlight = useRef(false);
    useEffect(() => {
        // Keep the one-time credential out of browser history and subsequent navigation.
        window.history.replaceState(window.history.state, '', window.location.pathname);
    }, []);
    async function submit(event) {
        event.preventDefault();
        if (inFlight.current) return;
        inFlight.current = true;
        setPending(true); setError(''); setMessage('');
        try {
            const response = await apiFetch(`${API_URL}/auth/${token ? 'verify-email' : 'resend-verification'}`, {
                method: 'POST', protectedRequest: false, body: JSON.stringify(token ? { token } : { email }),
            });
            const result = await response.json();
            setMessage(result.message); setVerified(Boolean(token));
        } catch (err) { setError(err.message); }
        finally { setPending(false); inFlight.current = false; }
    }
    return <main className="auth-page"><div className="auth-card">
        <h1>Verify your email</h1>
        <p className="auth-subtitle">Confirm your email address before entering your PIKO workspace.</p>
        {!verified && <form onSubmit={submit}>
            {!token && <><label htmlFor="verification-email">Email address</label><input id="verification-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></>}
            <button disabled={pending}>{pending ? 'Please wait…' : token ? 'Verify email' : 'Send verification email'}</button>
        </form>}
        {error && <p role="alert" className="auth-error">{error}</p>}
        {message && <p role="status">{message}</p>}
        <p className="auth-switch"><Link to="/login">Go to login</Link></p>
        {token && !verified && <a href="/verify-email">Request a new link</a>}
    </div></main>;
}
