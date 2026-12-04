const express = require("express");
const Goal = require("../models/Goal");

const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const validateResource = require("../middleware/validateResource");
router.use(requireAuth);
router.use(validateResource("goals"));
router.param("id", (req, res, next, id) => {
    if (!require("mongoose").isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid record ID." });
    next();
});

// GET: Fetch goals for a specific user
router.get("/", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const goals = await Goal.find({ userId }).sort({
            createdAt: -1
        });

        res.json(goals);
    } catch (error) {
        next(error);
    }
});

// POST: Create a new goal
router.post("/", async (req, res, next) => {
    try {
        const { text, dueDate } = req.body;
        const { userId } = req.auth;

        if (!text || !text.trim() || !userId) {
            return res.status(400).json({
                message: "Goal text and user ID are required"
            });
        }

        const goal = await Goal.create({
            text: text.trim(),
            dueDate: dueDate || "",
            userId
        });

        res.status(201).json({
            message: "Goal created successfully",
            goal
        });
    } catch (error) {
        next(error);
    }
});

// PUT: Update a goal
router.put("/:id", async (req, res, next) => {
    try {
        const { text, dueDate } = req.body;
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const goal = await Goal.findOneAndUpdate(
            {
                _id: req.params.id,
                userId
            },
            {
                text: text?.trim(),
                dueDate: dueDate || ""
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!goal) {
            return res.status(404).json({
                message: "Goal not found"
            });
        }

        res.json({
            message: "Goal updated successfully",
            goal
        });
    } catch (error) {
        next(error);
    }
});

// PATCH: Toggle goal completion
router.patch("/:id/toggle", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const goal = await Goal.findOne({
            _id: req.params.id,
            userId
        });

        if (!goal) {
            return res.status(404).json({
                message: "Goal not found"
            });
        }

        goal.completed = !goal.completed;

        await goal.save();

        res.json({
            message: "Goal updated successfully",
            goal
        });
    } catch (error) {
        next(error);
    }
});

// DELETE: Delete a goal
router.delete("/:id", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const goal = await Goal.findOneAndDelete({
            _id: req.params.id,
            userId
        });

        if (!goal) {
            return res.status(404).json({
                message: "Goal not found"
            });
        }

        res.json({
            message: "Goal deleted successfully"
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;