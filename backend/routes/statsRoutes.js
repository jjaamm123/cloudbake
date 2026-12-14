const express = require('express');
const router  = express.Router();
const User    = require('../models/user');
const Order   = require('../models/order');
const Review  = require('../models/Review');
const connectDB = require('../config/db');

router.get('/homepage', async (req, res) => {
    try {
        await connectDB();

        const totalCustomers = await User.countDocuments({ role: { $ne: 'admin' } });
        const totalOrders = await Order.countDocuments({ status: { $ne: 'Cancelled' } });
        const distinctHappyUsers = await Order.distinct('user', { status: { $ne: 'Cancelled' } });
        const happyCustomers = distinctHappyUsers.length;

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
