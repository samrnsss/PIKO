const mongoose = require('mongoose');

const fields = {
    tasks: { text: 1000, priority: 20, dueDate: 10 },
    goals: { text: 1000, dueDate: 10 },
    habits: { name: 1000 }, topics: { name: 1000 },
    projects: { name: 1000, description: 20000, dueDate: 10, status: 30, completed: 'boolean' },
    notes: { title: 1000, content: 50000 },
};

function validateResource(resource) {
    return (req, res, next) => {
        const fail = (message) => res.status(400).json({ message });
        if (req.params.id && !mongoose.isObjectIdOrHexString(req.params.id)) {
            return fail('Invalid record ID.');
        }
        if (!['POST', 'PUT'].includes(req.method)) return next();
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return fail('A JSON object is required.');
        }
        // Only allow explicit editable fields. Caller-supplied ownership is discarded.
        const clean = {};
        for (const [key, limit] of Object.entries(fields[resource])) {
            if (req.body[key] === undefined) continue;
            const value = req.body[key];
            if (limit === 'boolean') {
                if (typeof value !== 'boolean') return fail(`${key} must be a boolean.`);
            } else if (typeof value !== 'string' || value.length > limit) {
                return fail(`${key} must be text of at most ${limit} characters.`);
            }
            clean[key] = value;
        }
        const required = ['tasks', 'goals'].includes(resource) ? 'text' : 'name';
        if (resource !== 'notes' && (req.method === 'POST' || required in clean) && !clean[required]?.trim()) {
            return fail(`${required} is required.`);
        }
        if (resource === 'notes' && !clean.title?.trim() && !clean.content?.trim()) {
            return fail('Note title or content is required.');
        }
        if (req.method === 'PUT' && Object.keys(clean).length === 0) return fail('No editable fields provided.');
        if (clean.priority && !['Low', 'Medium', 'High'].includes(clean.priority)) return fail('Invalid priority.');
        if ('priority' in clean && !clean.priority) return fail('Invalid priority.');
        if ('status' in clean && !['Not Started', 'In Progress', 'Completed', 'not started'].includes(clean.status)) {
            return fail('Invalid project status.');
        }
        if (clean.dueDate) {
            const date = new Date(`${clean.dueDate}T00:00:00.000Z`);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(clean.dueDate) || !Number.isFinite(date.getTime()) ||
                date.toISOString().slice(0, 10) !== clean.dueDate) return fail('Invalid due date.');
        }
        req.body = clean;
        next();
    };
}

module.exports = validateResource;
