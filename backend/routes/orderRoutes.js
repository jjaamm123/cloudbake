const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Order = require('../models/order');
const CustomOrder = require('../models/CustomOrder');
const User = require('../models/user');
const Promo = require('../models/Promo');
const upload = require('../middleware/upload');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { sendOrderConfirmationEmail, sendCustomOrderEmail } = require('../utils/emailService');
const connectDB = require('../config/db');
const { computeCustomCakePricing } = require('../utils/customCakePricing');
const {
    resolveAndPriceOrderItems,
    decrementOrderStockAtomic,
    restoreOrderStock,
    awardOrderLoyaltyPoints,
    revokeOrderLoyaltyPoints,
    applyOrderStatusTransition
} = require('../utils/orderHelpers');

function getOptionalUserId(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        return decoded?.id || null;
    } catch {
        return null;
    }
}

router.post('/custom', upload.single('referenceImage'), async (req, res) => {
    try {
        await connectDB();
        const {
            customerName, email, phone,
            orderMode,
            flavor, size, layers, icing, fillings, extras,
            occasion, tiers, eventDate, guestCount, colorTheme, venueType, eventDecorations,
            specialRequest
        } = req.body;

        if (!customerName || !email || !phone) {
            return res.status(400).json({ success: false, message: 'Customer name, email, and phone are required.' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
            return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
        }

        const pricing = computeCustomCakePricing({ flavor, size, layers, tiers, icing, fillings, extras });
        const imageFilename = req.file ? req.file.path : '';
        const optionalUserId = getOptionalUserId(req);

        const customOrder = new CustomOrder({
            ...(optionalUserId ? { user: optionalUserId } : {}),
            customerName: String(customerName).trim(),
            email: String(email).trim(),
            phone: String(phone).trim(),
            orderMode: orderMode || 'unified',
            flavor: flavor || 'Not specified',
            size: size || '8"',
            layers: layers || '2',
            icing: icing || 'Not specified',
            fillings: fillings || '',
            extras: extras || '',
            occasion: occasion || '',
            tiers: tiers || '1',
            eventDate: eventDate || '',
            guestCount: guestCount || '',
            colorTheme: colorTheme || '',
            venueType: venueType || '',
            eventDecorations: eventDecorations || '',
            specialRequest: specialRequest || '',
            referenceImage: imageFilename,
            basePrice: pricing.basePrice,
            upgradesTotal: pricing.upgradesTotal,
            finalPrice: pricing.finalPrice,
            status: 'Pending'
        });

        const saved = await customOrder.save();

        sendCustomOrderEmail({
            to: saved.email,
            customerName: saved.customerName,
            orderId: saved._id,
            flavor: saved.flavor,
            size: saved.size,
            layers: saved.layers,
            tiers: saved.tiers,
            icing: saved.icing,
            fillings: saved.fillings,
            extras: saved.extras,
            finalPrice: saved.finalPrice,
            status: saved.status,
            isStatusUpdate: false
        }).catch(err => console.error('Custom order receipt email failed:', err));

        res.status(201).json({ success: true, data: saved });
    } catch (error) {
        const statusCode = error.statusCode || 500;
        console.error('Custom order submission error:', error);
        res.status(statusCode).json({ success: false, message: error.message || 'Server Error' });
    }
});

router.get('/custom/my', protect, async (req, res) => {
    try {
        await connectDB();
        const orders = await CustomOrder.find({
            $or: [{ user: req.user._id }, { email: req.user.email }]
        }).sort({ createdAt: -1 });
        return res.json({ success: true, orders });
    } catch (error) {
        console.error('Custom order history error:', error);
        return res.status(500).json({ success: false, message: 'Server Error' });
    }
});

router.post('/', protect, async (req, res) => {
    const { orderItems, shippingAddress, paymentMethod, promoCode } = req.body;

    try {
        await connectDB();

        const { resolvedItems, subtotal } = await resolveAndPriceOrderItems(orderItems);
        const normalizedMethod = paymentMethod === 'Khalti' ? 'Khalti' : 'COD';

        let appliedPromoCode = '';
        let appliedDiscount = 0;
        const rawPromo = promoCode ? String(promoCode).trim().toUpperCase() : '';
        if (rawPromo) {
            const promo = await Promo.findOne({ code: rawPromo });
            if (!promo) {
                return res.status(400).json({ message: 'Promo code not found' });
            }
            if (!promo.isActive) {
                return res.status(400).json({ message: 'This promo code is no longer active' });
            }
            if (new Date() > new Date(promo.expirationDate)) {
                return res.status(400).json({ message: 'This promo code has expired' });
            }
            if (subtotal < promo.minimumSpend) {
                return res.status(400).json({
                    message: `Minimum spend of NPR ${promo.minimumSpend} required for promo ${promo.code}`
                });
            }
            appliedPromoCode = promo.code;
            appliedDiscount = promo.discountPercentage;
        }

        const deliveryFee = 100;
        const tax = subtotal * 0.13;
        const gross = subtotal + deliveryFee + tax;
        const discountAmount = appliedDiscount > 0 ? Math.round(gross * (appliedDiscount / 100)) : 0;
        const serverTotalPrice = Math.round(gross - discountAmount);

        await decrementOrderStockAtomic(resolvedItems);

        const order = new Order({
            user: req.user._id,
            orderItems: resolvedItems,
            shippingAddress,
            paymentMethod: normalizedMethod,
            totalPrice: serverTotalPrice,
            promoCode: appliedPromoCode,
            discount: appliedDiscount,
            status: 'Processing'
        });

        let createdOrder;
        try {
            createdOrder = await order.save();
        } catch (saveErr) {
            await restoreOrderStock(order);
            throw saveErr;
        }

        // Persist shipping defaults and award COD points immediately (Khalti awards once verified)
        try {
            if (normalizedMethod !== 'Khalti') {
                await awardOrderLoyaltyPoints(createdOrder);
                await createdOrder.save();
            }

            if (shippingAddress) {
                const user = await User.findById(req.user._id);
                if (user) {
                    if (shippingAddress.phone) user.phone = shippingAddress.phone;
                    if (shippingAddress.address) user.address = shippingAddress.address;
                    if (shippingAddress.city) user.city = shippingAddress.city;
                    if (shippingAddress.postalCode) user.postalCode = shippingAddress.postalCode;
                    await user.save();
                }
            }
        } catch (userSyncErr) {
            console.error('Points / user update failed:', userSyncErr);
        }

        try {
            const user = await User.findById(req.user._id).select('name email');
            if (user?.email) {
                const addressStr = [
                    shippingAddress?.address,
                    shippingAddress?.city,
                    shippingAddress?.postalCode,
                    shippingAddress?.country
                ].filter(Boolean).join(', ');

                sendOrderConfirmationEmail({
                    to: user.email,
                    name: user.name,
                    orderId: createdOrder._id,
                    items: resolvedItems,
                    total: serverTotalPrice,
                    paymentMethod: normalizedMethod,
                    address: addressStr || 'Not provided'
                }).catch(err => console.error('Order confirmation email failed:', err));
            }
        } catch (emailErr) {
            console.error('Order email prep failed:', emailErr);
        }

        return res.status(201).json(createdOrder);
    } catch (error) {
        const statusCode = error.statusCode || 500;
        console.error(error);
        return res.status(statusCode).json({ message: error.message || 'Server Error' });
    }
});

router.get('/', protect, async (req, res) => {
    try {
        await connectDB();
        const orders = await Order.find({ user: req.user._id })
            .sort({ createdAt: -1 });

        res.json({ orders, count: orders.length });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.get('/:id', protect, async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid order ID' });
        }
        const order = await Order.findById(req.params.id)
            .populate('user', 'name email');

        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        const ownerId = order.user && (order.user._id || order.user).toString();
        if (req.user.role !== 'admin' && ownerId !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to view this order' });
        }

        return res.json(order);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Server Error' });
    }
});

// Customer cancellation (only while Processing)
router.put('/:id/cancel', protect, async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid order ID' });
        }
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Order not found' });

        if ((!order.user || order.user.toString() !== req.user._id.toString()) && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Not authorized to cancel this order' });
        }

        if (order.status !== 'Processing') {
            return res.status(400).json({
                message: `Cannot cancel order. Current status: "${order.status}". Only orders in "Processing" status can be cancelled.`
            });
        }

        order.status = 'Cancelled';
        order.isDelivered = false;
        await restoreOrderStock(order);
        await revokeOrderLoyaltyPoints(order);

        const updatedOrder = await order.save();
        res.json({ success: true, message: 'Order cancelled successfully', order: updatedOrder });
    } catch (error) {
        console.error('Cancel order error:', error);
        res.status(500).json({ message: 'Server Error' });
    }
});

router.put('/:id/status', protect, adminOnly, async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid order ID' });
        }
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Order not found' });

        const updatedOrder = await applyOrderStatusTransition(order, req.body.status);
        return res.json(updatedOrder);
    } catch (error) {
        const statusCode = error.statusCode || 500;
        console.error(error);
        return res.status(statusCode).json({ message: error.message || 'Server Error' });
    }
});

module.exports = router;
