const express  = require('express');
const router   = express.Router();
const mongoose = require('mongoose');
const Order    = require('../models/order');
const { protect } = require('../middleware/authMiddleware');

const KHALTI_SECRET_KEY  = process.env.KHALTI_SECRET_KEY  || 'Key 05bf95cc57244045b8df5fad06748dab';
const KHALTI_GATEWAY_URL = process.env.KHALTI_GATEWAY_URL || 'https://dev.khalti.com/api/v2';
const FRONTEND_URL       = process.env.FRONTEND_URL       || 'http://localhost:5000';

// ── POST /api/khalti/initiate ─────────────────────────────────────────
// Called from checkout.js after the order is created with paymentMethod "Khalti".
// It initiates a Khalti e-Payment and returns the payment_url to redirect the user.
router.post('/initiate', protect, async (req, res) => {
    const { orderId, amount, orderName, returnUrl, websiteUrl } = req.body;

    if (!orderId || !amount) {
        return res.status(400).json({ success: false, message: 'orderId and amount are required' });
    }

    // amount comes in NPR (rupees) — Khalti expects paisa (× 100)
    const amountInPaisa = Math.round(amount * 100);

    if (amountInPaisa < 1000) {
        return res.status(400).json({
            success: false,
            message: 'Khalti requires a minimum amount of Rs 10 (1000 paisa).'
        });
    }

    try {
        // Look up user info for customer_info
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        const gatewayUrl = process.env.KHALTI_GATEWAY_URL || 'https://dev.khalti.com/api/v2';
        const secretKey  = process.env.KHALTI_SECRET_KEY  || 'Key 05bf95cc57244045b8df5fad06748dab';
        const fallbackBase = process.env.FRONTEND_URL || 'http://localhost:5000';

        const finalReturnUrl  = returnUrl  || `${fallbackBase}/payment-verify.html`;
        const finalWebsiteUrl = websiteUrl || fallbackBase;

        const payload = {
            return_url:          finalReturnUrl,
            website_url:         finalWebsiteUrl,
            amount:              amountInPaisa,
            purchase_order_id:   orderId,
            purchase_order_name: orderName || `CloudBake Order #${String(orderId).slice(-8).toUpperCase()}`,
            customer_info: {
                name:  order.shippingAddress?.name  || 'Customer',
                email: req.user?.email              || '',
                phone: order.shippingAddress?.phone  || ''
            }
        };

        const khaltiRes = await fetch(`${gatewayUrl}/epayment/initiate/`, {
            method:  'POST',
            headers: {
                'Authorization': secretKey,
                'Content-Type':  'application/json'
            },
            body: JSON.stringify(payload)
        });

        const khaltiData = await khaltiRes.json();

        if (!khaltiRes.ok) {
            console.error('Khalti initiate error:', khaltiData);
            return res.status(khaltiRes.status).json({
                success: false,
                message: 'Failed to initiate Khalti payment',
                errors:  khaltiData
            });
        }

        // Save the pidx on the order for later verification
        order.khaltiPidx = khaltiData.pidx;
        await order.save();

        return res.json({
            success:     true,
            pidx:        khaltiData.pidx,
            payment_url: khaltiData.payment_url,
            expires_at:  khaltiData.expires_at
        });

    } catch (error) {
        console.error('Khalti initiation error:', error);
        return res.status(500).json({ success: false, message: 'Server error initiating payment' });
    }
});


// ── POST /api/khalti/verify ───────────────────────────────────────────
// Called from payment-verify.html after the user returns from Khalti.
// Performs the lookup API call to confirm the payment status.
// Public route (no protect) because Khalti returns external users without bearer token.
router.post('/verify', async (req, res) => {
    const { pidx, orderId } = req.body;

    if (!pidx) {
        return res.status(400).json({ success: false, message: 'pidx is required for verification' });
    }

    try {
        const gatewayUrl = process.env.KHALTI_GATEWAY_URL || 'https://dev.khalti.com/api/v2';
        const secretKey  = process.env.KHALTI_SECRET_KEY  || 'Key 05bf95cc57244045b8df5fad06748dab';

        // Call Khalti Lookup API
        const lookupRes = await fetch(`${gatewayUrl}/epayment/lookup/`, {
            method:  'POST',
            headers: {
                'Authorization': secretKey,
                'Content-Type':  'application/json'
            },
            body: JSON.stringify({ pidx })
        });

        const lookupData = await lookupRes.json();
        console.log('Khalti lookup response:', lookupData);

        // Find the order by pidx or orderId
        let order;
        if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
            order = await Order.findById(orderId).populate('user', 'name email');
        }
        if (!order) {
            order = await Order.findOne({ khaltiPidx: pidx }).populate('user', 'name email');
        }

        // Process based on Khalti status
        if (lookupData.status === 'Completed') {
            if (order) {
                order.isPaid              = true;
                order.paidAt              = order.paidAt || new Date();
                order.khaltiTransactionId = lookupData.transaction_id || order.khaltiTransactionId || '';
                order.status              = 'Confirmed';
                await order.save();
            }

            return res.json({
                success:       true,
                message:       'Payment verified successfully',
                status:        'Completed',
                transactionId: lookupData.transaction_id || (order ? order.khaltiTransactionId : ''),
                orderId:       order ? order._id : (orderId || null),
                amount:        lookupData.total_amount,
                order: order ? {
                    _id:                 order._id,
                    user:                order.user ? { name: order.user.name, email: order.user.email } : null,
                    orderItems:          order.orderItems,
                    shippingAddress:     order.shippingAddress,
                    totalPrice:          order.totalPrice,
                    discount:            order.discount || 0,
                    promoCode:           order.promoCode || '',
                    paymentMethod:       order.paymentMethod || 'Khalti',
                    isPaid:              order.isPaid,
                    paidAt:              order.paidAt,
                    createdAt:           order.createdAt,
                    khaltiTransactionId: order.khaltiTransactionId || lookupData.transaction_id || '',
                    khaltiPidx:          order.khaltiPidx || pidx,
                    status:              order.status
                } : null
            });

        } else if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found for this payment',
                khaltiStatus: lookupData.status
            });

        } else if (lookupData.status === 'Pending') {
            return res.json({
                success: false,
                message: 'Payment is still pending. Please wait or contact support.',
                status:  'Pending',
                orderId: order._id
            });

        } else if (lookupData.status === 'User canceled' || lookupData.status === 'Expired') {
            // Mark order as cancelled and restore stock
            if (order.status === 'Processing') {
                order.status = 'Cancelled';
                await order.save();

                // Restore stock
                const Product = require('../models/product');
                for (const item of order.orderItems) {
                    let stockField = 'stock';
                    if (item.variant === 'piece')      stockField = 'pieceStock';
                    else if (item.variant === 'whole') stockField = 'wholeStock';
                    if (item.product) {
                        await Product.findByIdAndUpdate(item.product, {
                            $inc: { [stockField]: item.qty }
                        });
                    }
                }
            }

            return res.json({
                success: false,
                message: lookupData.status === 'Expired'
                    ? 'Payment link has expired. Please try again.'
                    : 'Payment was cancelled.',
                status:  lookupData.status,
                orderId: order._id
            });

        } else {
            // Refunded, Initiated, or unknown status
            return res.json({
                success: false,
                message: `Payment status: ${lookupData.status}. Please contact support.`,
                status:  lookupData.status,
                orderId: order._id
            });
        }

    } catch (error) {
        console.error('Khalti verification error:', error);
        return res.status(500).json({ success: false, message: 'Server error verifying payment' });
    }
});

// ── GET /api/khalti/receipt/:orderId ──────────────────────────────────
// Returns receipt data for a confirmed Khalti order (e.g. for re-rendering receipt or printing)
router.get('/receipt/:orderId', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
            return res.status(400).json({ success: false, message: 'Invalid order ID' });
        }
        const order = await Order.findById(req.params.orderId).populate('user', 'name email');
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        return res.json({
            success: true,
            order: {
                _id:                 order._id,
                user:                order.user ? { name: order.user.name, email: order.user.email } : null,
                orderItems:          order.orderItems,
                shippingAddress:     order.shippingAddress,
                totalPrice:          order.totalPrice,
                discount:            order.discount || 0,
                promoCode:           order.promoCode || '',
                paymentMethod:       order.paymentMethod,
                isPaid:              order.isPaid,
                paidAt:              order.paidAt,
                createdAt:           order.createdAt,
                khaltiTransactionId: order.khaltiTransactionId,
                khaltiPidx:          order.khaltiPidx,
                status:              order.status
            }
        });
    } catch (error) {
        console.error('Error fetching receipt:', error);
        return res.status(500).json({ success: false, message: 'Server error retrieving receipt' });
    }
});

module.exports = router;
