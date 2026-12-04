import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { API_URL, apiFetch, onSessionExpired, resetApiSession } from "../lib/api";

const AuthContext = createContext();

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [authError, setAuthError] = useState("");
    const [authPending, setAuthPending] = useState(false);
    const actionPending = useRef(false);

    const checkSession = useCallback((signal) => {
        return apiFetch(`${API_URL}/auth/me`, { signal, protectedRequest: false })
            .then(response => response.json())
            .then(result => setUser(result.user))
            .catch(error => {
                if (error.name === "AbortError") return;
                if (error.status === 401) setUser(null);
                else setAuthError(error.message);
            })
            .finally(() => {
                if (!signal?.aborted) setAuthLoading(false);
            });
    }, []);

    function retryAuth() {
        setAuthLoading(true);
        setAuthError("");
        return checkSession();
    }

    useEffect(() => {
        // Old localStorage identity is never accepted as proof of login.
        try { localStorage.removeItem("pikoUser"); } catch { /* Storage may be disabled. */ }
        const controller = new AbortController();
        const unsubscribe = onSessionExpired(() => {
            resetApiSession();
            setUser(null);
            setAuthError("");
            setAuthLoading(false);
        });
        checkSession(controller.signal);
        return () => {
            controller.abort();
            unsubscribe();
        };
    }, [checkSession]);

    async function authenticate(endpoint, fields) {
        if (actionPending.current) return { success: false, message: "Please wait for the current request." };
        actionPending.current = true;
        setAuthPending(true);
        resetApiSession();
        try {
            const response = await apiFetch(`${API_URL}/auth/${endpoint}`, {
                method: "POST", body: JSON.stringify(fields), protectedRequest: false,
            });
            const result = await response.json();
            setUser(result.user || null);
            setAuthError("");
            return { success: true, verificationRequired: result.verificationRequired, message: result.message };
        } catch (error) {
            return { success: false, message: error.message };
        } finally {
            actionPending.current = false;
            setAuthPending(false);
            setAuthLoading(false);
        }
    }

    async function signup(name, email, contactNumber, password, confirmPassword) {
        return authenticate("signup", { name, email, contactNumber, password, confirmPassword });
    }

    async function login(email, password) {
        return authenticate("login", { email, password });
    }

    async function updateProfile(fields) {
        if (actionPending.current) return { success: false, message: "Please wait for the current request." };
        actionPending.current = true;
        setAuthPending(true);
        try {
            const response = await apiFetch(`${API_URL}/auth/me`, {
                method: "PUT", body: JSON.stringify(fields),
            });
            const result = await response.json();
            setUser(result.user);
            return { success: true, message: result.message };
        } catch (error) {
            return { success: false, message: error.message };
        } finally {
            actionPending.current = false;
            setAuthPending(false);
        }
    }

    async function logout() {
        if (actionPending.current) return { success: false, message: "Please wait for the current request." };
        actionPending.current = true;
        setAuthPending(true);
        try {
            await apiFetch(`${API_URL}/auth/logout`, { method: "POST", protectedRequest: false });
        } catch (error) {
            if (error.status !== 401) return { success: false, message: "Logout failed. " + error.message };
        } finally {
            actionPending.current = false;
            setAuthPending(false);
        }
        resetApiSession();
        setUser(null);
        setAuthError("");
        return { success: true };
    }

    return (
        <AuthContext.Provider value={{
            user, signup, login, updateProfile, logout,
            authLoading, authError, authPending, retryAuth,
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export default AuthContext;
