const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const { getAuthConfig } = require('./config/auth');
const csrfProtection = require('./middleware/csrfProtection');

function createApp() {
    const config = getAuthConfig();
    const app = express();
    app.disable('x-powered-by');
    app.use(cors({
        origin(origin, callback) {
            if (!origin || origin === config.origin) return callback(null, true);
            callback(Object.assign(new Error('Origin not allowed.'), { status: 403 }));
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'X-PIKO-CSRF'],
    }));
    app.use('/api', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    app.use('/api', rateLimit({
        windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false,
        message: { message: 'Too many requests. Please try again shortly.' },
    }));
    app.use(cookieParser());
    app.use('/api', csrfProtection);
    app.use(express.json({ limit: '128kb' }));
    app.use('/api/auth', require('./routes/auth'));
    for (const [path, file] of Object.entries({
        tasks: 'task', goals: 'goals', habits: 'habits', topics: 'topics', notes: 'notes', projects: 'projects',
    })) app.use(`/api/${path}`, require(`./routes/${file}`));
    app.get('/', (req, res) => res.json({ message: 'PIKO backend is running.' }));
    app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        if (err.code === 'EMAIL_DELIVERY_UNAVAILABLE') return res.status(503).json({
            message: 'Verification email is temporarily unavailable. Please contact support or try again later. If you already submitted signup, use Resend verification.',
        });
        if (err.code === 11000) return res.status(409).json({ message: 'Email is already registered.' });
        const status = ['ValidationError', 'CastError'].includes(err.name) ? 400 : (err.status || 500);
        if (status >= 500) console.error('API request failed:', err.name || 'Error');
        res.status(status).json({ message: status >= 500 ? 'Internal server error.' :
            status === 400 ? 'Invalid request.' : status === 413 ? 'Request is too large.' : err.message });
    });
    return app;
}

module.exports = { createApp };
