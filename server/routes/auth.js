const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');
const AuthSession = require('../models/AuthSession');
const requireAuth = require('../middleware/requireAuth');
const { issueSession, clearSessionCookie } = require('../utils/authTokens');
const { accountFields, contactNumber, profileFields, safeUser } = require('../utils/profileFields');
const { mailConfig, sendVerification, hash } = require('../utils/emailVerification');
const router = express.Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 20,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many sign-in attempts. Please try again in 15 minutes.' },
});
// A non-secret dummy hash prevents an unknown email from skipping bcrypt work.
const dummyHash = bcrypt.hashSync('invalid-account-placeholder', 10);

router.post('/signup', authLimiter, async (req, res) => {
    const profile = accountFields(req.body);
    const phone = contactNumber(req.body.contactNumber, true);
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72 || req.body.confirmPassword !== password) {
        return res.status(400).json({ message: 'Provide a name, valid email and password of at least 12 characters (at most 72 UTF-8 bytes).' });
    }
    if (await User.exists({ email: profile.email })) {
        return res.status(409).json({ message: 'Email is already registered' });
    }
    mailConfig(); // Fail before account creation when delivery is not configured.
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ ...profile, contactNumber: phone, passwordHash, requiresEmailVerification: true });
    await sendVerification(user, user.email);
    res.status(201).json({ message: 'Check your email to verify your account, then sign in.', verificationRequired: true });
});

router.post('/login', authLimiter, async (req, res) => {
    const { email, password } = req.body || {};
    // Preserve login for existing accounts, including older short passwords.
    if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
        typeof password !== 'string' || !password || password.length > 4096) {
        return res.status(400).json({ message: 'Email and password are required' });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    const passwordMatch = await bcrypt.compare(password, user?.passwordHash || dummyHash);
    if (!user || !passwordMatch) return res.status(401).json({ message: 'Invalid email or password' });
    if (user.requiresEmailVerification === true && !user.emailVerifiedAt) {
        return res.status(403).json({ message: 'Verify your email before signing in. You can request another verification email.' });
    }
    await issueSession(user, req, res);
    res.json({ message: 'Login successful', user: safeUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
    res.json({ user: safeUser(req.user) });
});

router.put('/me', requireAuth, async (req, res) => {
    const account = accountFields(req.body);
    const profile = { name: account.name, ...profileFields(req.body) };
    if ('contactNumber' in req.body) profile.contactNumber = contactNumber(req.body.contactNumber);
    const changingEmail = account.email !== req.user.email;
    if (changingEmail) {
        if (await User.exists({ email: account.email, _id: { $ne: req.auth.userId } })) return res.status(409).json({ message: 'Email is already registered.' });
        mailConfig();
        profile.pendingEmail = account.email;
    }
    const user = await User.findOneAndUpdate({ _id: req.auth.userId }, { $set: profile }, {
        returnDocument: "after", runValidators: true,
    });
    if (!user) return res.status(401).json({ message: 'Please sign in.' });
    if (changingEmail) {
        try { await sendVerification(user, account.email); }
        catch { return res.json({ message: 'Profile saved, but verification email could not be sent. Use Resend verification to try again. Your current email is unchanged.', user: safeUser(user) }); }
    }
    res.json({ message: changingEmail ? 'Profile saved. Verify your new email before it replaces your current address.' : 'Profile updated successfully.', user: safeUser(user) });
});

const verificationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many verification attempts. Please try again in 15 minutes.' },
});
router.post('/resend-verification', verificationLimiter, async (req, res) => {
    const email = req.body?.email;
    if (typeof email !== 'string' || email.length > 254) return res.status(400).json({ message: 'Provide an email address.' });
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (user && !user.emailVerifiedAt) await sendVerification(user, user.email);
    res.json({ message: 'If this address needs verification, a new email has been sent.' });
});
router.post('/request-email-verification', requireAuth, verificationLimiter, async (req, res) => {
    await sendVerification(req.user, req.user.pendingEmail || req.user.email);
    res.json({ message: 'Verification email sent. Check your inbox.' });
});
router.post('/verify-email', verificationLimiter, async (req, res) => {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ message: 'Invalid verification link.' });
    const filter = { emailVerificationHash: hash(token), emailVerificationExpiresAt: { $gt: new Date() } };
    const pending = await User.findOne(filter).select('+emailVerificationTarget');
    if (!pending) return res.status(400).json({ message: 'Verification link is expired or already used. Request a new one.' });
    const target = pending.emailVerificationTarget;
    if (target !== (pending.pendingEmail || pending.email)) return res.status(400).json({ message: 'This link has been replaced. Request a new one.' });
    // Single-use atomic update. Concurrent email changes/resends invalidate this operation.
    const user = await User.findOneAndUpdate({ ...filter, _id: pending._id,
        email: pending.email, pendingEmail: pending.pendingEmail ?? null,
    }, {
        $set: { email: target, emailVerifiedAt: new Date() },
        $unset: { pendingEmail: '', emailVerificationHash: '', emailVerificationExpiresAt: '', emailVerificationTarget: '' },
    }, { returnDocument: 'after', runValidators: true });
    if (!user) return res.status(400).json({ message: 'This link has been replaced or used. Request a new one.' });
    res.json({ message: 'Email verified. You can now sign in.' });
});

router.post('/logout', requireAuth, async (req, res) => {
    await AuthSession.updateOne({ _id: req.auth.sessionId, userId: req.auth.userId }, {
        $set: { revokedAt: new Date() },
    });
    clearSessionCookie(res);
    res.json({ message: 'Logged out successfully.' });
});

module.exports = router;
