const express = require("express");
const Habit = require("../models/Habit");

const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const validateResource = require("../middleware/validateResource");
router.use(requireAuth);
router.use(validateResource("habits"));
router.param("id", (req, res, next, id) => {
    if (!require("mongoose").isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid record ID." });
    next();
});

// GET: Fetch habits for a specific user
router.get("/", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const habits = await Habit.find({ userId }).sort({
            createdAt: -1
        });

        res.json(habits);
    } catch (error) {
        next(error);
    }
});

// POST: Create a new habit
router.post("/", async (req, res, next) => {
    try {
        const { name } = req.body;
        const { userId } = req.auth;

        if (!name || !name.trim() || !userId) {
            return res.status(400).json({
                message: "Habit name and user ID are required"
            });
        }

        const habit = await Habit.create({
            name: name.trim(),
            userId
        });

        res.status(201).json({
            message: "Habit created successfully",
            habit
        });
    } catch (error) {
        next(error);
    }
});

// PUT: Update a habit
router.put("/:id", async (req, res, next) => {
    try {
        const { name } = req.body;
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const habit = await Habit.findOneAndUpdate(
            {
                _id: req.params.id,
                userId
            },
            {
                name: name?.trim()
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!habit) {
            return res.status(404).json({
                message: "Habit not found"
            });
        }

        res.json({
            message: "Habit updated successfully",
            habit
        });
    } catch (error) {
        next(error);
    }
});

// PATCH: Toggle habit completion
router.patch("/:id/toggle", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const habit = await Habit.findOne({
            _id: req.params.id,
            userId
        });

        if (!habit) {
            return res.status(404).json({
                message: "Habit not found"
            });
        }

        habit.completed = !habit.completed;

        await habit.save();

        res.json({
            message: "Habit updated successfully",
            habit
        });
    } catch (error) {
        next(error);
    }
});

// DELETE: Delete a habit
router.delete("/:id", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required"
            });
        }

        const habit = await Habit.findOneAndDelete({
            _id: req.params.id,
            userId
        });

        if (!habit) {
            return res.status(404).json({
                message: "Habit not found"
            });
        }

        res.json({
            message: "Habit deleted successfully"
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;