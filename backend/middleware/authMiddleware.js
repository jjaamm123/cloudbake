const jwt = require('jsonwebtoken');
const User = require('../models/user');
const connectDB = require('../config/db');

const protect = async (req, res, next) => {
    if (
        req.headers.authorization &&
        req.headers.authorization.startsWith('Bearer')
    ) {
        try {
            const token = req.headers.authorization.split(' ')[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
            await connectDB();
            req.user = await User.findById(decoded.id).select('-password');

            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
            }

            return next();
        } catch (error) {
            console.error(error);
            if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
                return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
            }
            return res.status(500).json({ success: false, message: 'Server error during authentication' });
        }
    }

    return res.status(401).json({ success: false, message: 'Not authorized, no token' });
};

const adminOnly = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        return next();
    }
    return res.status(403).json({ success: false, message: 'Access denied. Admin privileges required.' });
};

module.exports = { protect, adminOnly };