const express = require("express");
const Topic = require("../models/Topic");

const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const validateResource = require("../middleware/validateResource");
router.use(requireAuth);
router.use(validateResource("topics"));
router.param("id", (req, res, next, id) => {
    if (!require("mongoose").isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid record ID." });
    next();
});

// GET all topics for a user
router.get("/", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({ message: "User ID is required" });
        }

        const topics = await Topic.find({ userId }).sort({ createdAt: -1 });
        res.json(topics);
    } catch (error) {
        next(error);
    }
});

// ADD a topic
router.post("/", async (req, res, next) => {
    try {
        const { name } = req.body;
        const { userId } = req.auth;

        if (!name || !name.trim() || !userId) {
            return res.status(400).json({
                message: "Name and User ID are required"
            });
        }

        const topic = await Topic.create({
            name: name.trim(),
            userId
        });

        res.status(201).json({
            message: "Topic created successfully",
            topic
        });
    } catch (error) {
        next(error);
    }
});

// EDIT a topic
router.put("/:id", async (req, res, next) => {
    try {
        const { name } = req.body;
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({ message: "User ID is required" });
        }

        const topic = await Topic.findOneAndUpdate(
            { _id: req.params.id, userId },
            { name: name?.trim() },
            { returnDocument: "after", runValidators: true }
        );

        if (!topic) {
            return res.status(404).json({ message: "Topic not found" });
        }

        res.json({ message: "Topic updated successfully", topic });
    } catch (error) {
        next(error);
    }
});

// TOGGLE completion
router.patch("/:id/toggle", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({ message: "User ID is required" });
        }

        const topic = await Topic.findOne({
            _id: req.params.id,
            userId
        });

        if (!topic) {
            return res.status(404).json({ message: "Topic not found" });
        }

        topic.completed = !topic.completed;
        await topic.save();

        res.json({ message: "Topic updated successfully", topic });
    } catch (error) {
        next(error);
    }
});

// DELETE a topic
router.delete("/:id", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({ message: "User ID is required" });
        }

        const topic = await Topic.findOneAndDelete({
            _id: req.params.id,
            userId
        });

        if (!topic) {
            return res.status(404).json({ message: "Topic not found" });
        }

        res.json({ message: "Topic deleted successfully" });
    } catch (error) {
        next(error);
    }
});

module.exports = router;