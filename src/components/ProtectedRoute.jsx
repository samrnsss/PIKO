import { Navigate } from "react-router-dom";
import { cloneElement } from "react";
import { useAuth } from "../context/useAuth";

function ProtectedRoute({ children }) {
    const { user, authLoading, authError, retryAuth } = useAuth();

    if (authLoading) return <p role="status">Checking your session…</p>;
    if (authError) return (
        <div role="alert">
            <p>{authError}</p>
            <button onClick={() => retryAuth()}>Retry</button>
        </div>
    );

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    // Remount the data provider when accounts change; never retain another user's state.
    return cloneElement(children, { key: user.id });
}

export default ProtectedRoute;
