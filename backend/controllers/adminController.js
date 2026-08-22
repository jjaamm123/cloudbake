// controllers/adminController.js
const Product = require('../models/product');
const Message = require('../models/Message');
const User    = require('../models/user');
const Promo   = require('../models/Promo');
const Order   = require('../models/order');
const CustomOrder = require('../models/CustomOrder');
const { sendEnquiryReply, sendPromoBlast } = require('../utils/emailService');
const { getTierFromPoints } = require('../utils/loyalty');
const connectDB = require('../config/db');

// ─── MENU ────────────────────────────────────────────────────

const addMenuItem = async (req, res) => {
    try {
        await connectDB();
        const productData = { ...req.body };
        if (req.file) {
            productData.image = req.file.path;
        }
        const newProduct = new Product(productData);
        const savedProduct = await newProduct.save();
        res.status(201).json({ success: true, data: savedProduct });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const fs = require('fs');
const path = require('path');

const updateMenuItem = async (req, res) => {
    try {
        await connectDB();
        const updateData = { ...req.body };
        
        if (req.file) {
            updateData.image = req.file.path;
            
            // Delete old image from server (only if it was local)
            const existingProduct = await Product.findById(req.params.id);
            if (existingProduct && existingProduct.image && existingProduct.image.startsWith('/uploads/')) {
                const oldImagePath = path.join(__dirname, '..', 'public', existingProduct.image);
                if (fs.existsSync(oldImagePath)) {
                    fs.unlinkSync(oldImagePath);
                }
            }
        }
        
        const updatedProduct = await Product.findByIdAndUpdate(
            req.params.id, 
            updateData, 
            { new: true } 
        );
        res.status(200).json({ success: true, data: updatedProduct });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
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

// ─── MESSAGES / ENQUIRIES ────────────────────────────────────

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

        // Always save the reply to DB first (so it's never lost)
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
            console.error(`⚠️ Reply saved but email failed for message ${req.params.id}:`, emailError);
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

// ─── WHOLESALE ───────────────────────────────────────────────

const getWholesaleApps = async (req, res) => {
    try {
        await connectDB();
        const apps = await User.find({ type: 'wholesale', isApprovedWholesale: false });
        res.status(200).json({ success: true, data: apps });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const approveWholesale = async (req, res) => {
    try {
        await connectDB();
        const user = await User.findByIdAndUpdate(req.params.id, { isApprovedWholesale: true }, { new: true });
        if (user) {
            try {
                const { sendWholesaleApprovalEmail } = require('../utils/emailService');
                await sendWholesaleApprovalEmail(user);
            } catch (emailErr) {
                console.error('Failed to send wholesale approval email:', emailErr.message);
            }
        }
        res.status(200).json({ success: true, message: 'Wholesale account approved!' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ─── PROMOS ──────────────────────────────────────────────────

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

// ─── USERS ───────────────────────────────────────────────────

const getAllUsers = async (req, res) => {
    try {
        await connectDB();
        const users = await User.find()
            .select('name email points tier role type createdAt')
            .sort({ createdAt: -1 });
        res.json({ success: true, data: users });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ─── ORDERS (Admin) ──────────────────────────────────────────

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

        order.status = status;

        if (status === 'Delivered') {
            order.isDelivered = true;
            order.deliveredAt = new Date();

            // Award loyalty points when delivered
            if (order.user) {
                const user = await User.findById(order.user);
                if (user) {
                    const pointsEarned = Math.floor(order.totalPrice / 10);
                    user.points += pointsEarned;
                    user.tier = getTierFromPoints(user.points);
                    await user.save();
                    console.log(`✅ Awarded ${pointsEarned} points to ${user.email} (${user.points} pts, ${user.tier})`);
                }
            }
        }

        const updated = await order.save();
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ─── CUSTOM ORDERS ──────────────────────────────────────────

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

        order.status = status;
        const updated = await order.save();
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getAnalytics = async (req, res) => {
    try {
        await connectDB();
        const totalOrdersCount = await Order.countDocuments();
        const lowStockCount = await Product.countDocuments({ stock: { $lt: 5 } });
        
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

module.exports = {
    // Analytics
    getAnalytics,
    // Menu
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    // Messages
    getContactQueries,
    replyToMessage,
    // Wholesale
    getWholesaleApps,
    approveWholesale,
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