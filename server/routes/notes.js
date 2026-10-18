const express = require('express');
const router = express.Router();
const Note = require('../models/Note');


//get: fetch notes for a user
router.get('/', async (req, res) => {
    try {
        const { userId } = req.query;
        if (!userId) {
            return res.status(400).json({ 
                message: "User ID is required",
            });
        }
        const notes = await Note.find({ userId }).sort({
            createdAt: -1,
        });
        res.json(notes);
    } catch (error) {
        console.error("Error fetching notes:", error);
        res.status(500).json({ 
            message: "Failed to fetch notes",
        });
    }
});

//post: create a new note
router.post('/', async (req, res) => {
    try {
        const { userId, title, content } = req.body;
        if (!userId) {
            return res.status(400).json({
                message: "User ID is required",
            });
        }
        if(!title?.trim() && !content?.trim()) {
            return res.status(400).json({
                message: "Note title or content is required",
            });
        }

        const note = await Note.create({ 
            userId, 
            title: title || "", 
            content: content || "",
        });

        res.status(201).json(note);
    } catch (error) {
        console.error("Error creating note:", error);
        res.status(500).json({
            message: "Failed to create note",
        });
    }
});

//put: update an existing note
router.put('/:id', async (req, res) => {
    try {
        const { userId, title, content } = req.body;

        if(!userId){
            return res.status(400).json({
                message: "User ID is required",
            });
        }

        const note = await Note.findOneAndUpdate(
            {
                _id: req.params.id,
                userId,
            },
            { 
                title: title ?? "",
                content: content ?? "",
            },
            { 
                new: true,
                runValidators: true,
            }
        );

        if (!note) {
            return res.status(404).json({
                message: "Note not found or user unauthorized",
            });
        }
        res.json(note);
    } catch (error) {
        console.error("Error updating note:", error);
        res.status(500).json({
            message: "Failed to update note",
        });
    }   
});

//delete: delete a note
router.delete('/:id', async (req, res) => {
    try {
        const { userId } = req.body;

        if(!userId){
            return res.status(400).json({
                message: "User ID is required",
            });
        }
        const note = await Note.findOneAndDelete({
            _id: req.params.id,
            userId,
        });

        if (!note) {
            return res.status(404).json({
                message: "Note not found or user unauthorized",
            });
        }
        res.json({ message: "Note deleted successfully" });
    } catch (error) {
        console.error("Error deleting note:", error);
        res.status(500).json({
            message: "Failed to delete note",
        });
    }
});

module.exports = router;