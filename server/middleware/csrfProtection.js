const { getAuthConfig } = require('../config/auth');

function csrfProtection(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    // This mandatory custom header forces cross-origin browsers to preflight.
    // Strict CORS plus exact Origin checks prevent a hostile site from sending it.
    if (req.get('Origin') !== getAuthConfig().origin || req.get('X-PIKO-CSRF') !== '1') {
        return res.status(403).json({ message: 'Request origin or CSRF header is invalid.' });
    }
    if (!req.is('application/json')) {
        return res.status(415).json({ message: 'Use application/json for API changes.' });
    }
    next();
}

module.exports = csrfProtection;
