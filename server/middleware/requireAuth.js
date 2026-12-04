const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AuthSession = require('../models/AuthSession');
const { getAuthConfig } = require('../config/auth');
const { verifyToken, clearSessionCookie } = require('../utils/authTokens');

async function requireAuth(req, res, next) {
    const token = req.cookies?.[getAuthConfig().cookieName];
    if (!token) return res.status(401).json({ message: 'Please sign in.' });
    let claims;
    try {
        claims = verifyToken(token);
    } catch (error) {
        if (!(error instanceof jwt.JsonWebTokenError)) return next(error);
        clearSessionCookie(res);
        return res.status(401).json({ message: 'Session expired or invalid. Please sign in.' });
    }
    try {
        const session = await AuthSession.findOne({
            _id: claims.sid, userId: claims.sub, revokedAt: null,
            expiresAt: { $gt: new Date() },
        }).lean();
        const user = session ? await User.findById(claims.sub).lean() : null;
        if (!user) {
            clearSessionCookie(res);
            return res.status(401).json({ message: 'Session expired or invalid. Please sign in.' });
        }
        if (user.requiresEmailVerification === true && !user.emailVerifiedAt) {
            clearSessionCookie(res);
            return res.status(401).json({ message: 'Verify your email before signing in.' });
        }
        req.auth = { userId: String(user._id), sessionId: String(session._id) };
        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
}

module.exports = requireAuth;
