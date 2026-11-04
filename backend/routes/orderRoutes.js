const express      = require('express');
const router       = express.Router();
const Order        = require('../models/order');
const CustomOrder  = require('../models/CustomOrder');
const User         = require('../models/user');
const Product      = require('../models/product');
const upload       = require('../middleware/upload');
const { protect } = require('../middleware/authMiddleware');
const { sendOrderConfirmationEmail } = require('../utils/emailService');
const { getTierFromPoints } = require('../utils/loyalty');
const connectDB    = require('../config/db');

// ── POST /api/orders/custom  (Custom Cake Maker submission) ────
router.post('/custom', upload.single('referenceImage'), async (req, res) => {
    try {
        await connectDB();
        const {
            customerName, email, phone,
            orderMode,
            flavor, size, layers, icing, fillings, extras,
            occasion, tiers, eventDate, guestCount, colorTheme, venueType, eventDecorations,
            specialRequest,
            basePrice, upgradesTotal, finalPrice
        } = req.body;

        // Basic validation
        if (!customerName || !email || !phone) {
            return res.status(400).json({ success: false, message: 'Customer name, email, and phone are required.' });
        }

        const imageFilename = req.file ? req.file.path : '';

        const customOrder = new CustomOrder({
            customerName, email, phone,
            orderMode: orderMode || 'regular',
            flavor:     flavor     || 'Not specified',
            size:       size       || '8"',
            layers:     layers     || '2',
            icing:      icing      || 'Not specified',
            fillings:   fillings   || '',
            extras:     extras     || '',
            occasion:   occasion   || '',
            tiers:      tiers      || '1',
            eventDate:  eventDate  || '',
            guestCount: guestCount || '',
            colorTheme: colorTheme || '',
            venueType:  venueType  || '',
            eventDecorations: eventDecorations || '',
            specialRequest: specialRequest || '',
            referenceImage: imageFilename,
            basePrice:      parseFloat(basePrice)     || 0,
            upgradesTotal:  parseFloat(upgradesTotal)  || 0,
            finalPrice:     parseFloat(finalPrice)     || 0,
            status: 'Pending'
        });

        const saved = await customOrder.save();
        res.status(201).json({ success: true, data: saved });
    } catch (error) {
        console.error('Custom order submission error:', error);
        res.status(500).json({ success: false, message: error.message || 'Server Error' });
    }
});

router.post('/', protect, async (req, res) => {
    const { orderItems, shippingAddress, paymentMethod, totalPrice, promoCode, discount } = req.body;

    if (!orderItems || orderItems.length === 0)
        return res.status(400).json({ message: 'No order items' });

    try {
        await connectDB();
        // Validate stock per item, using the correct stock field based on variant
        for (const item of orderItems) {
            let product;
            if (item.product && item.product.match(/^[0-9a-fA-F]{24}$/)) {
                product = await Product.findById(item.product);
            } else {
                product = await Product.findOne({ name: item.name });
            }

            if (!product) {
                return res.status(400).json({ message: `Product ${item.name} not found in database.` });
            }

            // Select the correct available stock based on the variant sent from the cart
            let availableStock;
            if (item.variant === 'piece') {
                availableStock = product.pieceStock;
            } else if (item.variant === 'whole') {
                availableStock = product.wholeStock;
            } else {
                availableStock = product.stock; // legacy fallback
            }

            if (availableStock < item.qty) {
                return res.status(400).json({
                    message: `Not enough stock for ${product.name}${item.variant ? ` (${item.variant})` : ''}. Only ${availableStock} available.`
                });
            }

            // Assign the correct ObjectId to item.product in case it was missing
            item.product = product._id;
        }

        const order = new Order({
            user: req.user._id,
            orderItems,
            shippingAddress,
            paymentMethod,
            totalPrice,
            promoCode: promoCode || '',
            discount:  discount  || 0,
            status:    'Processing'
        });

        const createdOrder = await order.save();

        // Decrement the correct stock field based on the item's variant
        for (const item of orderItems) {
            let stockField;
            if (item.variant === 'piece') {
                stockField = 'pieceStock';
            } else if (item.variant === 'whole') {
                stockField = 'wholeStock';
            } else {
                stockField = 'stock'; // legacy fallback
            }
            await Product.findByIdAndUpdate(item.product, {
                $inc: { [stockField]: -item.qty }
            });
        }

        // Award loyalty points
        try {
            const pointsEarned = Math.floor(totalPrice / 10);
            const user = await User.findById(req.user._id);
            if (user) {
                user.points += pointsEarned;
                user.tier    = getTierFromPoints(user.points);

                // Also update user's saved shipping info for future autofill
                if (shippingAddress) {
                    if (shippingAddress.phone) user.phone = shippingAddress.phone;
                    if (shippingAddress.address) user.address = shippingAddress.address;
                    if (shippingAddress.city) user.city = shippingAddress.city;
                    if (shippingAddress.postalCode) user.postalCode = shippingAddress.postalCode;
                }

                await user.save();
            }
        } catch (pointsError) {
            console.error('Points / user update failed:', pointsError);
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
                    to:            user.email,
                    name:          user.name,
                    orderId:       createdOrder._id,
                    items:         orderItems,
                    total:         totalPrice,
                    paymentMethod: paymentMethod || 'COD',
                    address:       addressStr   || 'Not provided'
                }).catch(err => console.error('Order confirmation email failed:', err));
            }
        } catch (emailErr) {
            console.error('Order email prep failed:', emailErr);
        }

        res.status(201).json(createdOrder);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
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
        const order = await Order.findById(req.params.id)
            .populate('user', 'name email');

        if (order) res.json(order);
        else       res.status(404).json({ message: 'Order not found' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

// ── CANCEL ORDER (Customer) ─────────────────────────────
router.put('/:id/cancel', protect, async (req, res) => {
    try {
        await connectDB();
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Order not found' });

        // Ensure the order belongs to this user (or user is admin)
        if (order.user && order.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Not authorized to cancel this order' });
        }

        // Only allow cancellation if status is 'Processing'
        if (order.status !== 'Processing') {
            return res.status(400).json({ 
                message: `Cannot cancel order. Current status: "${order.status}". Only orders in "Processing" status can be cancelled.` 
            });
        }

        order.status = 'Cancelled';
        order.isDelivered = false;

        // Restore stock for each item
        for (const item of order.orderItems) {
            let stockField;
            if (item.variant === 'piece') {
                stockField = 'pieceStock';
            } else if (item.variant === 'whole') {
                stockField = 'wholeStock';
            } else {
                stockField = 'stock';
            }
            if (item.product) {
                await Product.findByIdAndUpdate(item.product, {
                    $inc: { [stockField]: item.qty }
                });
            }
        }

        const updatedOrder = await order.save();
        res.json({ success: true, message: 'Order cancelled successfully', order: updatedOrder });
    } catch (error) {
        console.error('Cancel order error:', error);
        res.status(500).json({ message: 'Server Error' });
    }
});

// ── UPDATE ORDER STATUS (Admin) ─────────────────────────────
router.put('/:id/status', protect, async (req, res) => {
    const { status } = req.body;
    try {
        await connectDB();
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Order not found' });

        order.status = status;

        if (status === 'Delivered') {
            order.isDelivered = true;
            order.deliveredAt = new Date();

            // Award loyalty points when delivered (1 point per 10 NPR)
            if (order.user) {
                try {
                    const user = await User.findById(order.user);
                    if (user) {
                        const pointsEarned = Math.floor(order.totalPrice / 10);
                        user.points += pointsEarned;
                        user.tier = getTierFromPoints(user.points);
                        await user.save();
                        console.log(`✅ Awarded ${pointsEarned} points to user ${user.email} (now ${user.points} pts, tier: ${user.tier})`);
                    }
                } catch (pointsErr) {
                    console.error('Points update on delivery failed:', pointsErr);
                }
            }
        }

        if (status === 'Cancelled') {
            order.isDelivered = false;
        }

        const updatedOrder = await order.save();
        res.json(updatedOrder);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;
