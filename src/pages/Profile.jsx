import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_URL, apiFetch } from '../lib/api';
import { profileSections, profileCompletion } from '../lib/profile';
import options from '../../shared/profileOptions.json';
import './Profile.css';

function draftOf(user) {
    return { name: user.name, email: user.email, contactNumber: user.contactNumber || '',
        profilePicture: user.profilePicture || '', interests: user.interests || [],
        ...Object.fromEntries(profileSections.flatMap(section => section.fields.map(([key]) => [key, user[key] || '']))),
    };
}
export default function Profile() {
    const { user, updateProfile, logout, authPending } = useAuth();
    const navigate = useNavigate();
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(() => draftOf(user));
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [pictureLoading, setPictureLoading] = useState(false);
    const shown = editing ? draft : draftOf(user);
    const change = (key, value) => setDraft(current => ({ ...current, [key]: value }));
    async function save(event) {
        event.preventDefault(); setError(''); setMessage('');
        if (!draft.name.trim() || (draft.contactNumber && !/^\+[1-9]\d{7,14}$/.test(draft.contactNumber.replace(/[\s()-]/g, '')))) {
            setError('Enter a full name and a valid contact number with country code, or leave contact number empty.'); return;
        }
        const result = await updateProfile(draft);
        if (!result.success) { setError(result.message); return; }
        setMessage(result.message || 'Profile updated successfully.'); setEditing(false);
    }
    async function verifyEmail() {
        if (sending) return;
        setSending(true); setError(''); setMessage('');
        try {
            const response = await apiFetch(`${API_URL}/auth/request-email-verification`, { method: 'POST' });
            setMessage((await response.json()).message);
        } catch (err) { setError(err.message); }
        finally { setSending(false); }
    }
    async function handlePicture(event) {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
            setError('Choose a PNG, JPEG or WebP image up to 5 MB.'); return;
        }
        setPictureLoading(true); setError('');
        const url = URL.createObjectURL(file);
        try {
            const image = new Image(); image.src = url; await image.decode();
            const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
            const ctx = canvas.getContext('2d'); const side = Math.min(image.width, image.height);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 256, 256);
            ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
            change('profilePicture', canvas.toDataURL('image/jpeg', 0.8));
        } catch { setError('This image could not be read. Please choose another.'); }
        finally { URL.revokeObjectURL(url); setPictureLoading(false); }
    }
    async function handleLogout() {
        const result = await logout();
        if (!result.success) { setError(result.message); return; }
        navigate('/login');
    }
    function field(key, label, type = 'text') {
        const id = `profile-${key}`;
        return <div className="profile-field" key={key}><label htmlFor={id}>{label}</label>
            {!editing ? <p>{shown[key] || 'Not provided'}</p> : type === 'select' ?
                <select id={id} value={draft[key]} onChange={e => change(key, e.target.value)}><option value="">Not specified</option>{options[key].map(value => <option key={value}>{value}</option>)}</select>
                : type === 'textarea' ? <textarea id={id} maxLength={1000} rows={4} value={draft[key]} onChange={e => change(key, e.target.value)} />
                    : <input id={id} type={type} maxLength={key === 'email' ? 254 : 100} value={draft[key]} required={['name', 'email'].includes(key)}
                        min={type === 'date' ? '1900-01-01' : undefined} max={type === 'date' ? new Date().toISOString().slice(0, 10) : undefined}
                        onChange={e => change(key, e.target.value)} />}
        </div>;
    }
    const completion = profileCompletion(shown);
    return <div className="profile-page profile-completion-page"><div className="profile-card">
        <div className="profile-large-avatar">{shown.profilePicture ? <img src={shown.profilePicture} alt="Your profile" /> : user.name?.charAt(0).toUpperCase()}</div>
        <h1>Your profile</h1><p className="profile-email">Make this space yours. All profile-completion fields are optional.</p>
        <div className="profile-completion-meter"><label htmlFor="profile-completion">Optional profile completion: {completion}%</label><progress id="profile-completion" max="100" value={completion} /><p>Your workspace is available whether or not you complete your profile.</p></div>
        {error && <p role="alert" className="profile-error">{error}</p>}
        {message && <p role="status" className="profile-success">{message}</p>}
        <form onSubmit={save}>
            <fieldset disabled={authPending || pictureLoading}><legend>Account details</legend><div className="profile-field-grid">
                {field('name', 'Full name')}{field('email', 'Email address', 'email')}{field('contactNumber', 'Contact number (include country code)', 'tel')}
            </div><p>Email: {user.emailVerified ? 'Verified' : 'Not verified'} · Phone: Not verified (SMS verification is not enabled)</p>
                {user.legacyAccount && !user.emailVerified && <p>Your existing account remains available. You can verify your email below.</p>}
                {user.pendingEmail && <p>Pending email: {user.pendingEmail}. Your current email stays active until the new address is verified.</p>}
                {(!user.emailVerified || user.pendingEmail) && <button type="button" disabled={sending} onClick={verifyEmail}>{sending ? 'Sending…' : 'Resend verification email'}</button>}
            </fieldset>
            {profileSections.map((section, index) => <fieldset key={section.title} disabled={authPending || pictureLoading}><legend>{section.title} <small>Optional</small></legend>
                {index === 0 && editing && <div className="profile-picture-input"><label htmlFor="profile-picture">Profile picture</label><input id="profile-picture" type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePicture} /><p>Up to 5 MB. Saved as a small square image.</p>{draft.profilePicture && <button type="button" onClick={() => change('profilePicture', '')}>Remove picture</button>}</div>}
                <div className="profile-field-grid">{section.fields.map(args => field(...args))}</div>
            </fieldset>)}
            <fieldset disabled={authPending}><legend>Interests and preferences <small>Optional</small></legend>
                <div className="profile-interests">{editing ? options.interests.map(value => <label key={value}><input type="checkbox" checked={draft.interests.includes(value)} onChange={e => change('interests', e.target.checked ? [...draft.interests, value] : draft.interests.filter(item => item !== value))} />{value}</label>) : <p>{shown.interests.join(', ') || 'No interests selected'}</p>}</div>
            </fieldset>
            {editing ? <div className="profile-edit-actions"><button disabled={authPending || pictureLoading} type="submit">{authPending ? 'Saving…' : 'Save Changes'}</button><button type="button" className="profile-cancel-btn" disabled={authPending || pictureLoading} onClick={() => { setEditing(false); setError(''); setDraft(draftOf(user)); }}>Cancel</button></div>
                : <button className="profile-edit-btn" type="button" onClick={() => { setDraft(draftOf(user)); setEditing(true); setError(''); setMessage(''); }}>Edit Profile</button>}
        </form>
        {!editing && <button className="profile-logout-btn" onClick={handleLogout} disabled={authPending}>Logout</button>}
    </div></div>;
}
