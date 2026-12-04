const { randomBytes, createHash } = require('node:crypto');
const nodemailer = require('nodemailer');
const User = require('../models/User');
const { getAuthConfig } = require('../config/auth');

function mailConfig() {
    const port = Number(process.env.SMTP_PORT || 587);
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM || !Number.isInteger(port) || port < 1 || port > 65535) {
        throw Object.assign(new Error('Email delivery is not configured. Please contact support.'), { status: 503, code: 'EMAIL_DELIVERY_UNAVAILABLE' });
    }
    return {
        host: process.env.SMTP_HOST, port, secure: port === 465,
        requireTLS: port !== 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
        connectionTimeout: 10000, socketTimeout: 15000,
    };
}
const hash = token => createHash('sha256').update(token).digest('hex');
async function sendVerification(user, address) {
    const config = mailConfig();
    const token = randomBytes(32).toString('hex');
    // A hash and expiry are stored; the raw token exists only in the email.
    await User.updateOne({ _id: user._id }, { $set: {
        emailVerificationHash: hash(token), emailVerificationExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        emailVerificationTarget: address,
    } });
    const link = `${getAuthConfig().origin}/verify-email#token=${token}`;
    try {
        await nodemailer.createTransport(config).sendMail({
            from: process.env.SMTP_FROM, to: address, subject: 'Verify your PIKO email',
            text: `Verify your email address to continue with PIKO. This link expires in 30 minutes and can be used once:\n\n${link}\n\nIf you did not request this, you can ignore this message.`,
        });
    } catch {
        // Provider errors may contain credentials or recipients. Do not log or return them.
        throw Object.assign(new Error('Unable to send verification email. Please try resending later.'), { status: 503, code: 'EMAIL_DELIVERY_UNAVAILABLE' });
    }
}
module.exports = { mailConfig, sendVerification, hash };
