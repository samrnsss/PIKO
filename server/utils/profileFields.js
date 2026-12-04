const options = require('../../shared/profileOptions.json');
const optionalFields = ['profilePicture', 'dateOfBirth', 'ageGroup', 'gender', 'country', 'state', 'city', 'aboutMe', 'occupation', 'educationLevel', 'currentRole', 'userCategory', 'interests'];
function invalid(message) { throw Object.assign(new Error(message), { status: 422 }); }
function text(value, label, max) {
    if (typeof value !== 'string' || value.length > max || /[<>]/.test(value) || [...value].some(char => char.charCodeAt(0) < 32 && !['\n', '\r', '\t'].includes(char))) invalid(`${label} must be plain text (up to ${max} characters).`);
    return value.trim();
}
function accountFields(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Provide account details.');
    const name = text(body.name, 'Full name', 100);
    const email = text(body.email, 'Email', 254).toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Provide a full name and valid email address.');
    return { name, email };
}
function contactNumber(value, required = false) {
    const phone = text(value, 'Contact number', 32).replace(/[\s()-]/g, '');
    if ((!phone && required) || (phone && !/^\+[1-9]\d{7,14}$/.test(phone))) invalid('Enter a contact number with country code, such as +919876543210 (8–15 digits).');
    return phone;
}
function profileFields(body) {
    const result = {};
    for (const key of optionalFields) {
        if (!(key in body)) continue;
        const value = body[key];
        if (key === 'interests') {
            if (!Array.isArray(value) || value.length > options.interests.length || value.some(item => !options.interests.includes(item))) invalid('Choose valid interests.');
            result[key] = [...new Set(value)];
        } else if (key === 'profilePicture') {
            if (typeof value !== 'string' || value.length > 90000) invalid('Profile picture must be smaller than 65 KB.');
            if (value) {
                const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
                if (!match) invalid('Use a PNG, JPEG or WebP profile picture.');
                const bytes = Buffer.from(match[2], 'base64');
                const valid = match[1] === 'png' ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
                    : match[1] === 'jpeg' ? bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
                        : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
                if (!valid || bytes.length > 65000) invalid('Use a valid image smaller than 65 KB.');
            }
            result[key] = value;
        } else {
            result[key] = text(value, key, key === 'aboutMe' ? 1000 : 100);
            if (options[key] && result[key] && !options[key].includes(result[key])) invalid(`Choose a valid ${key}.`);
            if (key === 'dateOfBirth' && value) {
                const date = new Date(`${value}T00:00:00.000Z`);
                if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || value > new Date().toISOString().slice(0, 10) || value < '1900-01-01') invalid('Provide a valid date of birth between 1900 and today.');
            }
        }
    }
    return result;
}
function safeUser(user) {
    const result = { id: user._id, name: user.name, email: user.email,
        contactNumber: user.contactNumber || '', phoneVerified: false,
        emailVerified: Boolean(user.emailVerifiedAt), pendingEmail: user.pendingEmail || '',
        legacyAccount: user.requiresEmailVerification !== true };
    for (const key of optionalFields) result[key] = user[key] ?? (key === 'interests' ? [] : '');
    return result;
}
module.exports = { accountFields, contactNumber, profileFields, safeUser, optionalFields };
