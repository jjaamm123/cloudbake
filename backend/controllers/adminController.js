// controllers/adminController.js
const jwt = require('jsonwebtoken');
const Product = require('../models/product');
const Message = require('../models/Message');
const User    = require('../models/user');
const Promo   = require('../models/Promo');
const Order   = require('../models/order');
const CustomOrder = require('../models/CustomOrder');
const { sendEnquiryReply, sendPromoBlast, sendCustomOrderEmail } = require('../utils/emailService');
const { applyOrderStatusTransition } = require('../utils/orderHelpers');
const connectDB = require('../config/db');

function sanitizeProductPayload(rawBody, file) {
    const data = { ...rawBody };
    if (file) {
        data.image = file.path;
    }
    if (Object.prototype.hasOwnProperty.call(data, 'wholeWeight')) {
        const rawWeight = data.wholeWeight;
        if (rawWeight === '' || rawWeight === null || rawWeight === undefined) {
            data.wholeWeight = 0;
        } else {
            const parsedWeight = Number(rawWeight);
            if (!Number.isFinite(parsedWeight) || parsedWeight < 0) {
                const err = new Error('Whole cake weight must be a non-negative number (in grams).');
                err.statusCode = 400;
                throw err;
            }
            data.wholeWeight = parsedWeight;
        }
    }
    return data;
}

const addMenuItem = async (req, res) => {
    try {
        await connectDB();
        const productData = sanitizeProductPayload(req.body, req.file);
        const newProduct = new Product(productData);
        const savedProduct = await newProduct.save();
        res.status(201).json({ success: true, data: savedProduct });
    } catch (error) {
        const status = error.statusCode || (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500);
        res.status(status).json({ success: false, message: error.message });
    }
};

const updateMenuItem = async (req, res) => {
    try {
        await connectDB();
        const updateData = sanitizeProductPayload(req.body, req.file);

        const updatedProduct = await Product.findByIdAndUpdate(
            req.params.id, 
            updateData, 
            { new: true, runValidators: true } 
        );
        if (!updatedProduct) {
            return res.status(404).json({ success: false, message: 'Menu item not found' });
        }
        res.status(200).json({ success: true, data: updatedProduct });
    } catch (error) {
        const status = error.statusCode || (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500);
        res.status(status).json({ success: false, message: error.message });
    }
};

const deleteMenuItem = async (req, res) => {
    try {
        await connectDB();
        await Product.findByIdAndDelete(req.params.id);
        res.status(200).json({ success: true, message: 'Menu item deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getContactQueries = async (req, res) => {
    try {
        await connectDB();
        const messages = await Message.find().sort({ createdAt: -1 }); // Newest first
        res.status(200).json({ success: true, data: messages });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const replyToMessage = async (req, res) => {
    try {
        await connectDB();
        const { replyText } = req.body;
        if (!replyText) return res.status(400).json({ success: false, message: 'Reply text required' });

        const msg = await Message.findById(req.params.id);
        if (!msg) return res.status(404).json({ success: false, message: 'Message not found' });

        // Always save the reply and mark as read first
        msg.isRead    = true;
        msg.replied   = true;
        msg.replyText = replyText;
        await msg.save();

        // Then attempt to send the email
        let emailSent = false;
        let emailError = '';
        try {
            await sendEnquiryReply({
                to: msg.email,
                name: msg.name,
                originalMessage: msg.message,
                replyMessage: replyText
            });
            emailSent = true;
        } catch (emailErr) {
            emailError = emailErr.message || 'Unknown email error';
            console.error(`Reply saved but email failed for message ${req.params.id}:`, emailError);
        }

        res.json({
            success: true,
            emailSent,
            message: emailSent
                ? `Reply sent successfully to ${msg.email}`
                : `Reply saved but email delivery failed: ${emailError}. Check your EMAIL_USER/EMAIL_PASS in .env.`
        });
    } catch (error) {
        console.error('Reply error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

const markMessageRead = async (req, res) => {
    try {
        await connectDB();
        const msg = await Message.findByIdAndUpdate(
            req.params.id,
            { isRead: true },
            { new: true }
        );
        if (!msg) return res.status(404).json({ success: false, message: 'Message not found' });
        return res.json({ success: true, data: msg });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const createPromo = async (req, res) => {
    try {
        await connectDB();
        const { code, discountPercentage, expirationDate, minimumSpend } = req.body;
        const promo = await Promo.create({
            code: code.toUpperCase().trim(),
            discountPercentage,
            expirationDate,
            minimumSpend: minimumSpend || 0
        });
        res.status(201).json({ success: true, data: promo });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'Promo code already exists' });
        }
        res.status(500).json({ success: false, message: error.message });
    }
};

const getAllPromos = async (req, res) => {
    try {
        await connectDB();
        const promos = await Promo.find().sort({ createdAt: -1 });
        res.json({ success: true, data: promos });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const togglePromo = async (req, res) => {
    try {
        await connectDB();
        const promo = await Promo.findById(req.params.id);
        if (!promo) return res.status(404).json({ success: false, message: 'Promo not found' });

        promo.isActive = !promo.isActive;
        await promo.save();

        res.json({ success: true, data: promo, message: `Promo ${promo.isActive ? 'activated' : 'deactivated'}` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const sendPromoBlastToAll = async (req, res) => {
    try {
        await connectDB();
        const { promoId } = req.body;
        const promo = await Promo.findById(promoId);
        if (!promo) return res.status(404).json({ success: false, message: 'Promo not found' });

        // Fetch all customer users
        const users = await User.find({ role: { $ne: 'admin' } }).select('email name');
        if (users.length === 0) {
            return res.json({ success: true, message: 'No users to send to', sent: 0 });
        }

        let sentCount = 0;
        for (const user of users) {
            try {
                await sendPromoBlast({
                    to: user.email,
                    promoCode: promo.code,
                    discountPercentage: promo.discountPercentage,
                    expirationDate: promo.expirationDate
                });
                sentCount++;
            } catch (emailErr) {
                console.error(`Failed to send promo blast to ${user.email}:`, emailErr.message);
            }
        }

        res.json({ success: true, message: `Promo blast sent to ${sentCount} users`, sent: sentCount });
    } catch (error) {
        console.error('Promo blast error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

const getAllUsers = async (req, res) => {
    try {
        await connectDB();
        const users = await User.find()
            .select('name email points tier role createdAt')
            .sort({ createdAt: -1 });
        res.json({ success: true, data: users });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getAllOrders = async (req, res) => {
    try {
        await connectDB();
        const orders = await Order.find()
            .populate('user', 'name email')
            .sort({ createdAt: -1 });
        res.json({ success: true, data: orders });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const updateOrderStatus = async (req, res) => {
    try {
        await connectDB();
        const { status } = req.body;
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

        const updated = await applyOrderStatusTransition(order, status);
        res.json({ success: true, data: updated });
    } catch (error) {
        const code = error.statusCode || 500;
        res.status(code).json({ success: false, message: error.message });
    }
};

const getCustomOrders = async (req, res) => {
    try {
        await connectDB();
        const orders = await CustomOrder.find().sort({ createdAt: -1 });
        res.json({ success: true, data: orders });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const updateCustomOrderStatus = async (req, res) => {
    try {
        await connectDB();
        const { status } = req.body;
        const allowed = ['Pending', 'Confirmed', 'Baking', 'Completed', 'Cancelled'];
        if (!allowed.includes(status)) {
            return res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${allowed.join(', ')}` });
        }
        const order = await CustomOrder.findById(req.params.id);
        if (!order) return res.status(404).json({ success: false, message: 'Custom order not found' });

        const prevStatus = order.status;
        order.status = status;
        const updated = await order.save();

        if (prevStatus !== status && (status === 'Confirmed' || status === 'Cancelled') && order.email) {
            sendCustomOrderEmail({
                to: order.email,
                customerName: order.customerName,
                orderId: order._id,
                flavor: order.flavor,
                size: order.size,
                layers: order.layers,
                tiers: order.tiers,
                icing: order.icing,
                fillings: order.fillings,
                extras: order.extras,
                finalPrice: order.finalPrice,
                status: order.status,
                isStatusUpdate: true
            }).catch(err => console.error('Custom order status email failed:', err));
        }

        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getAnalytics = async (req, res) => {
    try {
        await connectDB();
        const totalOrdersCount = await Order.countDocuments();
        const allProducts = await Product.find({ isAvailable: { $ne: false } }).lean();
        const lowStockCount = allProducts.filter(p => {
            if (p.sellAsPiece && (p.pieceStock || 0) < 5) return true;
            if (p.sellAsWhole && (p.wholeStock || 0) < 5) return true;
            if (!p.sellAsPiece && !p.sellAsWhole && (p.stock || 0) < 5) return true;
            return false;
        }).length;
        
        const revenueAggregation = await Order.aggregate([
            { $match: { status: 'Delivered' } },
            { $group: { _id: null, totalRevenue: { $sum: "$totalPrice" } } }
        ]);
        const totalRevenue = revenueAggregation.length > 0 ? revenueAggregation[0].totalRevenue : 0;

        res.json({
            success: true,
            data: {
                totalRevenue,
                totalOrders: totalOrdersCount,
                lowStockItems: lowStockCount
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const adminLogin = async (req, res) => {
    try {
        await connectDB();
        const { email, password } = req.body || {};

        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Email and password are required' });
        }

        const trimmedEmail = String(email).trim();
        const user = await User.findOne({ email: trimmedEmail.toLowerCase() })
            || await User.findOne({ email: trimmedEmail });

        if (!user || !(await user.matchPassword(password))) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        if (user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Access denied. Admin account required.' });
        }

        const token = jwt.sign(
            { id: user._id },
            process.env.JWT_SECRET || 'fallback_secret',
            { expiresIn: '1d' }
        );

        return res.json({
            success: true,
            token,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message || 'Server error' });
    }
};

const getAdminProfile = async (req, res) => {
    return res.json({
        success: true,
        user: {
            _id: req.user._id,
            name: req.user.name,
            email: req.user.email,
            role: req.user.role
        }
    });
};

module.exports = {
    // Auth
    adminLogin,
    getAdminProfile,
    // Analytics
    getAnalytics,
    // Menu
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    // Messages
    getContactQueries,
    replyToMessage,
    markMessageRead,
    // Promos
    createPromo,
    getAllPromos,
    togglePromo,
    sendPromoBlastToAll,
    // Users
    getAllUsers,
    // Orders
    getAllOrders,
    updateOrderStatus,
    // Custom Orders
    getCustomOrders,
    updateCustomOrderStatus
};