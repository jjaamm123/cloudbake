const express = require('express');
const router  = express.Router();
const User    = require('../models/user');
const Order   = require('../models/order');
const Product = require('../models/product');
const Review  = require('../models/Review');
const connectDB = require('../config/db');

// @route   GET /api/stats/homepage
// @desc    Dynamic customer statistics connected directly to MongoDB
// @access  Public
router.get('/homepage', async (req, res) => {
    try {
        await connectDB();

        // 1. Total registered customers (excluding admin accounts)
        const totalCustomers = await User.countDocuments({ role: { $ne: 'admin' } });

        // 2. Total successful / active orders (excluding Cancelled)
        const totalOrders = await Order.countDocuments({ status: { $ne: 'Cancelled' } });

        // 3. Happy customers (distinct customers who have placed at least one non-cancelled order)
        const distinctHappyUsers = await Order.distinct('user', { status: { $ne: 'Cancelled' } });
        const happyCustomers = distinctHappyUsers.length;

        // 4. Overall customer rating (real average from Review collection in MongoDB)
        const reviews = await Review.find({}, 'rating').lean();
        let averageRating = 0;
        if (reviews.length > 0) {
            const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
            averageRating = parseFloat((sum / reviews.length).toFixed(1));
        }

        res.json({
            success: true,
            totalCustomers,
            totalOrders,
            happyCustomers,
            averageRating
        });
    } catch (error) {
        console.error('Error fetching homepage stats:', error);
        res.status(500).json({ success: false, message: 'Server error retrieving statistics' });
    }
});

module.exports = router;
