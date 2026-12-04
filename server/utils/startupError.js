function formatStartupError(error, env = process.env) {
    let output = env.NODE_ENV === 'production'
        ? `${error.name || 'Error'}: ${error.message || 'Startup failed.'}`
        : (error.stack || String(error));

    const sensitive = [env.JWT_SECRET, env.MONGO_URI];
    if (env.MONGO_URI) {
        try {
            const uri = new URL(env.MONGO_URI);
            sensitive.push(uri.username, uri.password);
            for (const value of [uri.username, uri.password]) {
                try { sensitive.push(decodeURIComponent(value)); } catch { /* Keep encoded value. */ }
            }
        } catch { /* Malformed URIs are still redacted in full below. */ }
    }
    // Redact complete values first, then credentials that a driver may quote separately.
    for (const value of sensitive.filter(Boolean).sort((a, b) => b.length - a.length)) {
        output = output.split(value).join('[REDACTED]');
    }
    return output.replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[REDACTED_MONGO_URI]');
}

module.exports = { formatStartupError };
