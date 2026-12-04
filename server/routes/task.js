const express = require("express");
const Task = require("../models/Task");

const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const validateResource = require("../middleware/validateResource");
router.use(requireAuth);
router.use(validateResource("tasks"));
router.param("id", (req, res, next, id) => {
    if (!require("mongoose").isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid record ID." });
    next();
});


// =========================
// GET ALL TASKS FOR A USER
// =========================

router.get("/", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "userId is required"
            });
        }

        const tasks = await Task.find({ userId })
            .sort({ createdAt: -1 });

        res.json(tasks);
    } catch (error) {
        next(error);
    }
});


// =========================
// CREATE TASK
// =========================

router.post("/", async (req, res, next) => {
    try {
        const { text, priority, dueDate } = req.body;
        const { userId } = req.auth;

        if (!text || !userId) {
            return res.status(400).json({
                message: "Task text and userId are required"
            });
        }

        const task = new Task({
            text,
            priority,
            dueDate,
            userId
        });

        await task.save();

        res.status(201).json({
            message: "Task created successfully",
            task
        });
    } catch (error) {
        next(error);
    }
});


// =========================
// UPDATE TASK
// =========================

router.put("/:id", async (req, res, next) => {
    try {
        const { text, priority, dueDate } = req.body;
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "userId is required"
            });
        }

        const task = await Task.findOneAndUpdate(
            {
                _id: req.params.id,
                userId
            },
            {
                text,
                priority,
                dueDate
            },
            {
                returnDocument: "after",
                runValidators: true
            }
        );

        if (!task) {
            return res.status(404).json({
                message: "Task not found"
            });
        }

        res.json({
            message: "Task updated successfully",
            task
        });
    } catch (error) {
        next(error);
    }
});


// =========================
// TOGGLE TASK
// =========================

router.patch("/:id/toggle", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "userId is required"
            });
        }

        const task = await Task.findOne({
            _id: req.params.id,
            userId
        });

        if (!task) {
            return res.status(404).json({
                message: "Task not found"
            });
        }

        task.completed = !task.completed;

        await task.save();

        res.json({
            message: "Task status updated successfully",
            task
        });
    } catch (error) {
        next(error);
    }
});


// =========================
// DELETE TASK
// =========================

router.delete("/:id", async (req, res, next) => {
    try {
        const { userId } = req.auth;

        if (!userId) {
            return res.status(400).json({
                message: "userId is required"
            });
        }

        const task = await Task.findOneAndDelete({
            _id: req.params.id,
            userId
        });

        if (!task) {
            return res.status(404).json({
                message: "Task not found"
            });
        }

        res.json({
            message: "Task deleted successfully"
        });
    } catch (error) {
        next(error);
    }
});


module.exports = router;