const express = require("express");
const mongoose = require("mongoose");
const Project = require("../models/Project");

const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const validateResource = require("../middleware/validateResource");
router.use(requireAuth);
router.use(validateResource("projects"));
router.param("id", (req, res, next, id) => {
    if (!require("mongoose").isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid record ID." });
    next();
});

//get: fetch projects for a user
router.get("/", async (req, res, next) => {
    try {
        const { userId } = req.auth;
        if(!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ 
                message: "Invalid user ID" 
            });
        }

        const projects = await Project.find({ userId }).sort({
            createdAt: -1,
        });
        res.json(projects);
    } catch (error) {
        next(error);
    }
});

//post: create a new project
router.post("/", async (req, res, next) => {
    try {
        const { name, description, dueDate, status, completed } = req.body;
        const { userId } = req.auth;

        if(!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ 
                message: "Invalid user ID" 
            });
        }

        if(!name || !name.trim()) {
            return res.status(400).json({ 
                message: "Project name is required" 
            });
        }

        const project = await Project.create({
            userId,
            name: name.trim(),
            description,
            dueDate,
            status,
            completed,
        });
        res.status(201).json(project);
    } catch (error) {
        next(error);
    }
});

//update project
router.put("/:id", async (req, res, next) => {
    try {
        const { name, description, dueDate, status, completed } = req.body;
        const { userId } = req.auth;
        

        if(
            !mongoose.Types.ObjectId.isValid(userId) ||
            !mongoose.Types.ObjectId.isValid(req.params.id)
        ) {
            return res.status(400).json({ 
                message: "Invalid project ID" 
            });
        }

        
        const project = await Project.findOneAndUpdate(
            {
                _id: req.params.id,
                userId,},
            {
                
                name,
                description,
                dueDate,
                status,
                completed
            },
            { 
                returnDocument: "after",
                runValidators: true,}
        );
        if(!project) {
            return res.status(404).json({ 
                message: "Project not found" 
            });
        }
        res.json(project);
    } catch (error) {
        next(error);
    }
});

//delete project
router.delete("/:id", async (req, res, next) => {
    try {
        const { userId } = req.auth;
        const { id } = req.params;

        if(
            !mongoose.Types.ObjectId.isValid(userId) || 
            !mongoose.Types.ObjectId.isValid(id)
        ) {
            return res.status(400).json({ 
                message: "Invalid user ID or project ID" 
            });
        }

        const project = await Project.findOneAndDelete({
            _id: id,
            userId,
        });

        if(!project) {
            return res.status(404).json({ 
                message: "Project not found" 
            });
        }

        res.json({
            message: "Project deleted successfully",
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;

