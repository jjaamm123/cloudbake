const express = require('express');
const router  = express.Router();
// 1. Remove the email service and import the database model instead
const Message = require('../models/Message');
const connectDB = require('../config/db');

router.post('/', async (req, res) => {
    const { name, email, phone, subject, message } = req.body;

    if (!name || !email || !message) {
        return res.status(400).json({
            message: 'Name, email, and message are required.'
        });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ message: 'Invalid email address.' });
    }

    try {
        await connectDB();
        const newMessage = new Message({
            name: name.trim(),
            email: email.trim(),
            phone: phone ? String(phone).trim() : '',
            message: subject ? `[Subject: ${subject}] ${message.trim()}` : message.trim()
        });

        // 3. Save it directly to MongoDB
        await newMessage.save();

        res.status(200).json({
            success: true,
            message: 'Your message has been sent! We\'ll get back to you soon.'
        });
    } catch (error) {
        console.error('Contact form database error:', error);
        res.status(500).json({
            message: 'Failed to send message. Please try again later.'
        });
    }
});

module.exports = router;