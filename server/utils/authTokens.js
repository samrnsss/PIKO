const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const AuthSession = require('../models/AuthSession');
const { getAuthConfig } = require('../config/auth');

function verifyToken(token) {
    const config = getAuthConfig();
    const claims = jwt.verify(token, config.secret, {
        algorithms: ['HS256'], issuer: config.issuer, audience: config.audience,
    });
    if (!claims || typeof claims !== 'object' ||
        !mongoose.isObjectIdOrHexString(claims.sub) ||
        !mongoose.isObjectIdOrHexString(claims.sid) ||
        !Number.isInteger(claims.exp) || !Number.isInteger(claims.iat)) {
        throw new jwt.JsonWebTokenError('Invalid session claims');
    }
    return claims;
}

async function issueSession(user, req, res) {
    const config = getAuthConfig();
    const expiresAt = new Date((Math.floor(Date.now() / 1000) + config.lifetime) * 1000);
    const session = await AuthSession.create({ userId: user._id, expiresAt });
    const token = jwt.sign({ sid: String(session._id) }, config.secret, {
        algorithm: 'HS256', subject: String(user._id), expiresIn: config.lifetime,
        issuer: config.issuer, audience: config.audience,
    });
    // Replacing a browser session must not leave its previous token active.
    const previous = req.cookies?.[config.cookieName];
    if (previous) {
        let claims;
        try { claims = verifyToken(previous); } catch { /* Invalid old cookie is replaced. */ }
        if (claims) await AuthSession.updateOne(
            { _id: claims.sid, userId: claims.sub, revokedAt: null },
            { $set: { revokedAt: new Date() } },
        );
    }
    res.cookie(config.cookieName, token, {
        ...config.cookieOptions, maxAge: config.lifetime * 1000,
    });
}

function clearSessionCookie(res) {
    const config = getAuthConfig();
    res.clearCookie(config.cookieName, config.cookieOptions);
}

module.exports = { verifyToken, issueSession, clearSessionCookie };
