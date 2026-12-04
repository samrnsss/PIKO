const express = require('express');
const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const validateResource = require("../middleware/validateResource");
router.use(requireAuth);
router.use(validateResource("notes"));
router.param("id", (req, res, next, id) => {
    if (!require("mongoose").isObjectIdOrHexString(id)) return res.status(400).json({ message: "Invalid record ID." });
    next();
});
const Note = require('../models/Note');


//get: fetch notes for a user
router.get('/', async (req, res, next) => {
    try {
        const { userId } = req.auth;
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
        next(error);
    }
});

//post: create a new note
router.post('/', async (req, res, next) => {
    try {
        const { title, content } = req.body;
        const { userId } = req.auth;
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
        next(error);
    }
});

//put: update an existing note
router.put('/:id', async (req, res, next) => {
    try {
        const { title, content } = req.body;
        const { userId } = req.auth;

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
                returnDocument: "after",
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
        next(error);
    }   
});

//delete: delete a note
router.delete('/:id', async (req, res, next) => {
    try {
        const { userId } = req.auth;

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
        next(error);
    }
});

module.exports = router;