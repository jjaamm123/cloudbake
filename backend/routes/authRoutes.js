const express = require('express');
const router  = express.Router();
const jwt     = require('jsonwebtoken');
const User    = require('../models/user');
const { protect } = require('../middleware/authMiddleware');
const connectDB = require('../config/db');
const {
    sendWelcomeEmail,
    sendLoginNotificationEmail
} = require('../utils/emailService');
const { getTierFromPoints, pointsToNextTier } = require('../utils/loyalty');

const generateToken = (id, rememberMe = false) =>
    jwt.sign({ id }, process.env.JWT_SECRET || 'fallback_secret', { expiresIn: rememberMe ? '30d' : '1d' });

router.post('/register', async (req, res) => {
    const { name, email, password, phone, address, city, postalCode } = req.body;

    try {
        await connectDB();
        if (!name || !email || !password) {
            return res.status(400).json({ message: 'Name, email, and password are required' });
        }

        const userExists = await User.findOne({ email });
        if (userExists)
            return res.status(400).json({ message: 'User already exists' });

        const startingPoints = 10;
        const user = await User.create({
            name,
            email,
            phone: phone || '',
            address: address || '',
            city: city || 'Kathmandu',
            postalCode: postalCode || '44600',
            password,
            role:   'customer',
            points: startingPoints,
            tier:   getTierFromPoints(startingPoints)
        });

        if (user) {
            sendWelcomeEmail({ to: email, name })
                .catch(err => console.error('Welcome email failed:', err));

            const progress = pointsToNextTier(user.points);
            res.status(201).json({
                _id:          user._id,
                name:         user.name,
                email:        user.email,
                phone:        user.phone || '',
                address:      user.address || '',
                city:         user.city || 'Kathmandu',
                postalCode:   user.postalCode || '44600',
                role:         user.role,
                points:       user.points,
                tier:         user.tier,
                nextTier:     progress?.next   || null,
                pointsNeeded: progress?.needed || 0,
                joinDate:     user.createdAt,
                token:        generateToken(user._id)
            });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.post('/login', async (req, res) => {
    const { email, password, rememberMe } = req.body;

    try {
        await connectDB();
        const user = await User.findOne({ email });

        if (user && (await user.matchPassword(password))) {
            const correctTier = getTierFromPoints(user.points);
            if (user.tier !== correctTier) {
                user.tier = correctTier;
                await user.save();
            }

            const loginTime = new Date().toLocaleString('en-US', {
                weekday: 'long', year: 'numeric', month: 'long',
                day: 'numeric', hour: '2-digit', minute: '2-digit',
                timeZoneName: 'short'
            });
            const ua      = req.headers['user-agent'] || '';
            const browser = ua.includes('Chrome')  ? 'Google Chrome'
                          : ua.includes('Firefox') ? 'Mozilla Firefox'
                          : ua.includes('Safari')  ? 'Safari'
                          : ua.includes('Edge')    ? 'Microsoft Edge'
                          : 'Unknown browser';

            sendLoginNotificationEmail({ to: email, name: user.name, time: loginTime, browser })
                .catch(err => console.error('Login notification email failed:', err));

            const Order  = require('../models/order');
            const orders = await Order.find({ user: user._id }).sort({ createdAt: -1 });
            const lastOrder = orders && orders.length > 0 ? orders[0] : null;
            const shippingAddress = lastOrder?.shippingAddress || {};

            const phone = user.phone || shippingAddress.phone || '';
            const address = user.address || shippingAddress.address || '';
            const city = user.city || shippingAddress.city || 'Kathmandu';
            const postalCode = user.postalCode || shippingAddress.postalCode || '44600';

            const progress = pointsToNextTier(user.points);
            res.json({
                _id:          user._id,
                name:         user.name,
                email:        user.email,
                phone:        phone,
                address:      address,
                city:         city,
                postalCode:   postalCode,
                role:         user.role,
                points:       user.points,
                tier:         user.tier,
                nextTier:     progress?.next   || null,
                pointsNeeded: progress?.needed || 0,
                joinDate:     user.createdAt,
                token:        generateToken(user._id, !!rememberMe)
            });
        } else {
            res.status(401).json({ message: 'Invalid email or password' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.get('/profile', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('-password');
        if (!user) return res.status(404).json({ message: 'User not found' });

        const correctTier = getTierFromPoints(user.points);
        if (user.tier !== correctTier) {
            user.tier = correctTier;
            await user.save();
        }

        const Order  = require('../models/order');
        const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
        const progress = pointsToNextTier(user.points);

        const lastOrder = orders && orders.length > 0 ? orders[0] : null;
        const shippingAddress = lastOrder?.shippingAddress || {};

        res.json({
            _id:          user._id,
            name:         user.name,
            email:        user.email,
            phone:        user.phone || shippingAddress.phone || '',
            address:      user.address || shippingAddress.address || '',
            city:         user.city || shippingAddress.city || 'Kathmandu',
            postalCode:   user.postalCode || shippingAddress.postalCode || '44600',
            role:         user.role,
            points:       user.points,
            tier:         user.tier,
            nextTier:     progress?.next   || null,
            pointsNeeded: progress?.needed || 0,
            joinDate:     user.createdAt,
            orders:       orders.length
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.put('/profile', protect, async (req, res) => {
    try {
        await connectDB();
        const { name, phone, address, city, postalCode } = req.body;
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (name) user.name = name;
        if (phone !== undefined) user.phone = phone;
        if (address !== undefined) user.address = address;
        if (city !== undefined) user.city = city;
        if (postalCode !== undefined) user.postalCode = postalCode;

        await user.save();
        res.json({
            success: true,
            _id: user._id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            address: user.address,
            city: user.city,
            postalCode: user.postalCode,
            points: user.points,
            tier: user.tier
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.put('/password', protect, async (req, res) => {
    try {
        await connectDB();
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ message: 'Current password and new password are required' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ message: 'New password must be at least 6 characters' });
        }

        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        const isMatch = await user.matchPassword(currentPassword);
        if (!isMatch) {
            return res.status(401).json({ message: 'Current password is incorrect' });
        }

        user.password = newPassword;
        await user.save();

        res.json({ success: true, message: 'Password updated successfully' });
    } catch (error) {
        console.error('Password change error:', error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.post('/update-points', protect, async (req, res) => {
    try {
        const { totalPrice } = req.body;
        if (!totalPrice || totalPrice <= 0)
            return res.status(400).json({ message: 'Invalid totalPrice' });

        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: 'User not found' });

        const pointsEarned = Math.floor(totalPrice / 10);
        user.points += pointsEarned;
        user.tier    = getTierFromPoints(user.points);
        await user.save();

        const progress = pointsToNextTier(user.points);
        res.json({
            points:       user.points,
            tier:         user.tier,
            pointsEarned,
            nextTier:     progress?.next   || null,
            pointsNeeded: progress?.needed || 0
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
