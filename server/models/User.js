const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        contactNumber: { type: String, default: "" },
        // Missing on legacy accounts: they keep access, without claiming verified email.
        requiresEmailVerification: { type: Boolean },
        emailVerifiedAt: { type: Date },
        pendingEmail: { type: String },
        emailVerificationHash: { type: String, select: false },
        emailVerificationExpiresAt: { type: Date, select: false },
        emailVerificationTarget: { type: String, select: false },
        profilePicture: { type: String, default: "" },
        dateOfBirth: { type: String, default: "" },
        ageGroup: { type: String, default: "" },
        gender: { type: String, default: "" },
        country: { type: String, default: "" },
        state: { type: String, default: "" },
        city: { type: String, default: "" },
        aboutMe: { type: String, default: "" },
        occupation: { type: String, default: "" },
        educationLevel: { type: String, default: "" },
        currentRole: { type: String, default: "" },
        userCategory: { type: String, default: "" },
        interests: { type: [String], default: [] },

        passwordHash: {
            type: String,
            required: true,
            select: false
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("User", userSchema);
