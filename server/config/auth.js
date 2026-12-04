function getAuthConfig() {
    const secret = process.env.JWT_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32 || secret.includes("replace-with")) {
        throw new Error("Set JWT_SECRET to a random secret of at least 32 bytes.");
    }
    const production = process.env.NODE_ENV === "production";
    const clientUrl = process.env.CLIENT_URL || (production ? "" : "http://localhost:5173");
    let origin;
    try {
        const url = new URL(clientUrl);
        if (!['http:', 'https:'].includes(url.protocol) || url.origin !== clientUrl ||
            (production && url.protocol !== 'https:')) throw new Error();
        origin = url.origin;
    } catch {
        throw new Error("CLIENT_URL must be an exact frontend origin (HTTPS in production).");
    }
    const lifetime = Number(process.env.JWT_SESSION_SECONDS || 28800);
    if (!Number.isInteger(lifetime) || lifetime < 60 || lifetime > 86400) {
        throw new Error("JWT_SESSION_SECONDS must be between 60 and 86400.");
    }
    return {
        secret, origin, lifetime,
        issuer: 'piko-api', audience: 'piko-web',
        cookieName: production ? '__Host-piko_session' : 'piko_session',
        cookieOptions: { httpOnly: true, secure: production, sameSite: 'lax', path: '/' },
    };
}

module.exports = { getAuthConfig };
