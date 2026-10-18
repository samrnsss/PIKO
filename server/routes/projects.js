const express = require("express");
const mongoose = require("mongoose");
const Project = require("../models/Project");

const router = express.Router();

//get: fetch projects for a user
router.get("/", async (req, res) => {
    try {
        const { userId } = req.query;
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
        res.status(500).json({
            message: "Failed to fetch projects",
            error: error.message,
        });
    }
});

//post: create a new project
router.post("/", async (req, res) => {
    try {
        const { 
            userId,
            name, 
            description, 
            dueDate, 
            status,
            completed

        } = req.body;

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
        res.status(500).json({
            message: "Failed to create project",
            error: error.message,
        });
    }
});

//update project
router.put("/:id", async (req, res) => {
    try {
        const{
            userId,
            name,
            description,
            dueDate,
            status,
            completed
        } = req.body;
        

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
                new: true,
                runValidators: true,}
        );
        if(!project) {
            return res.status(404).json({ 
                message: "Project not found" 
            });
        }
        res.json(project);
    } catch (error) {
        res.status(500).json({
            message: "Failed to update project",
            error: error.message,
        });
    }
});

//delete project
router.delete("/:id", async (req, res) => {
    try {
        const { userId } = req.query;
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
        res.status(500).json({
            message: "Failed to delete project",
            error: error.message,
        });
    }
});

module.exports = router;

