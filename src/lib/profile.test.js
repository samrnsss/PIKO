import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profileSections, profileCompletion } from './profile.js';
test('completion counts only optional fields and supports legacy users', () => {
    assert.equal(profileCompletion({ name: 'Legacy', email: 'legacy@example.test' }), 0);
    const full = Object.fromEntries(profileSections.flatMap(section => section.fields.map(([key]) => [key, 'value'])));
    assert.equal(profileCompletion({ ...full, profilePicture: 'data:image/jpeg;base64,...', interests: ['Other'] }), 100);
    assert.equal(profileCompletion({ interests: [] }), 0);
    assert.ok(profileCompletion({ interests: ['Other'] }) > 0);
});
