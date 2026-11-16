const express = require('express');
const router  = express.Router();
const User    = require('../models/user');
const Order   = require('../models/order');
const Product = require('../models/product');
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

        // 4. Overall customer rating (average of active product ratings from DB)
        const products = await Product.find({ isAvailable: { $ne: false } }, 'rating');
        let averageRating = 4.9;
        if (products.length > 0) {
            const sum = products.reduce((acc, p) => acc + (p.rating || 4.5), 0);
            averageRating = parseFloat((sum / products.length).toFixed(1));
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
