const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Order = require('../models/order');
const { protect } = require('../middleware/authMiddleware');
const connectDB = require('../config/db');
const {
    restoreOrderStock,
    awardOrderLoyaltyPoints,
    revokeOrderLoyaltyPoints
} = require('../utils/orderHelpers');

const SANDBOX_KHALTI_KEY = 'Key 05bf95cc57244045b8df5fad06748dab';

function getKhaltiConfig() {
    return {
        secretKey: process.env.KHALTI_SECRET_KEY || SANDBOX_KHALTI_KEY,
        gatewayUrl: process.env.KHALTI_GATEWAY_URL || 'https://dev.khalti.com/api/v2',
        fallbackBase: process.env.FRONTEND_URL || 'http://localhost:5000'
    };
}

function handleKhaltiFetchError(res, error, gatewayUrl, fallbackMessage) {
    const code = error?.cause?.code || error?.code;
    if (code === 'UND_ERR_CONNECT_TIMEOUT' || error?.name === 'AbortError') {
        return res.status(504).json({
            success: false,
            message: `Khalti gateway (${gatewayUrl}) timed out and is currently unreachable. Please try again shortly or choose Cash on Delivery.`
        });
    }
    if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || error?.message === 'fetch failed') {
        return res.status(502).json({
            success: false,
            message: `Could not reach Khalti gateway (${gatewayUrl}). Please try again shortly or choose Cash on Delivery.`
        });
    }
    return res.status(500).json({ success: false, message: fallbackMessage });
}

// Initiate Khalti e-Payment and store pidx on the order
router.post('/initiate', protect, async (req, res) => {
    const { orderId, orderName, returnUrl, websiteUrl } = req.body;

    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
        return res.status(400).json({ success: false, message: 'Valid orderId is required' });
    }

    try {
        await connectDB();

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (req.user.role !== 'admin' && (!order.user || order.user.toString() !== req.user._id.toString())) {
            return res.status(403).json({ success: false, message: 'Not authorized to pay for this order' });
        }
        if (order.status === 'Cancelled') {
            return res.status(400).json({ success: false, message: 'Cannot initiate payment for a cancelled order.' });
        }
        if (order.isPaid) {
            return res.status(400).json({ success: false, message: 'This order is already paid.' });
        }

        // Khalti expects amount in paisa computed strictly from server order.totalPrice
        const amountInPaisa = Math.round(Number(order.totalPrice) * 100);
        if (amountInPaisa < 1000) {
            return res.status(400).json({
                success: false,
                message: 'Khalti requires a minimum amount of Rs 10 (1000 paisa).'
            });
        }

        const { secretKey, gatewayUrl, fallbackBase } = getKhaltiConfig();

        const payload = {
            return_url: returnUrl || `${fallbackBase}/payment-verify.html`,
            website_url: websiteUrl || fallbackBase,
            amount: amountInPaisa,
            purchase_order_id: order._id.toString(),
            purchase_order_name: orderName || `CloudBake Order #${String(order._id).slice(-8).toUpperCase()}`,
            customer_info: {
                name: order.shippingAddress?.name || 'Customer',
                email: req.user?.email || '',
                phone: order.shippingAddress?.phone || ''
            }
        };

        const khaltiRes = await fetch(`${gatewayUrl}/epayment/initiate/`, {
            method: 'POST',
            headers: {
                'Authorization': secretKey,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const khaltiData = await khaltiRes.json();

        if (!khaltiRes.ok) {
            console.error('Khalti initiate error:', khaltiData);
            return res.status(khaltiRes.status).json({
                success: false,
                message: khaltiData.detail || khaltiData.message || 'Failed to initiate Khalti payment',
                error: khaltiData
            });
        }

        order.khaltiPidx = khaltiData.pidx;
        await order.save();

        return res.json({
            success: true,
            pidx: khaltiData.pidx,
            payment_url: khaltiData.payment_url,
            expires_at: khaltiData.expires_at,
            expires_in: khaltiData.expires_in
        });
    } catch (error) {
        console.error('Khalti initiation error:', error);
        return handleKhaltiFetchError(res, error, getKhaltiConfig().gatewayUrl, 'Server error initiating Khalti payment');
    }
});

// Verify payment status via Khalti lookup API
router.post('/verify', async (req, res) => {
    const { pidx, orderId } = req.body;

    if (!pidx) {
        return res.status(400).json({ success: false, message: 'pidx is required for verification' });
    }

    try {
        await connectDB();

        const { secretKey, gatewayUrl } = getKhaltiConfig();

        const lookupRes = await fetch(`${gatewayUrl}/epayment/lookup/`, {
            method: 'POST',
            headers: {
                'Authorization': secretKey,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ pidx })
        });

        const lookupData = await lookupRes.json();
        console.log('Khalti lookup response:', lookupData);

        let order = null;
        if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
            order = await Order.findById(orderId).populate('user', 'name email');
        }
        if (!order) {
            order = await Order.findOne({ khaltiPidx: pidx }).populate('user', 'name email');
        }

        if (lookupData.status === 'Completed') {
            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: 'Order not found for this payment',
                    khaltiStatus: lookupData.status
                });
            }

            const expectedPaisa = Math.round(Number(order.totalPrice) * 100);
            if (Number(lookupData.total_amount) < expectedPaisa) {
                return res.status(400).json({
                    success: false,
                    message: 'Paid amount does not match the order total.'
                });
            }

            if (!order.isPaid) {
                order.isPaid = true;
                order.paidAt = order.paidAt || new Date();
                order.khaltiTransactionId = lookupData.transaction_id || order.khaltiTransactionId || '';
                if (order.status === 'Processing') {
                    order.status = 'Confirmed';
                }
                await awardOrderLoyaltyPoints(order);
                await order.save();
            }

            return res.json({
                success: true,
                message: 'Payment verified successfully',
                status: 'Completed',
                transactionId: lookupData.transaction_id || order.khaltiTransactionId || '',
                orderId: order._id,
                amount: lookupData.total_amount,
                order: {
                    _id: order._id,
                    user: order.user ? { name: order.user.name, email: order.user.email } : null,
                    orderItems: order.orderItems,
                    shippingAddress: order.shippingAddress,
                    totalPrice: order.totalPrice,
                    discount: order.discount || 0,
                    promoCode: order.promoCode || '',
                    paymentMethod: order.paymentMethod || 'Khalti',
                    isPaid: order.isPaid,
                    paidAt: order.paidAt,
                    createdAt: order.createdAt,
                    khaltiTransactionId: order.khaltiTransactionId || lookupData.transaction_id || '',
                    khaltiPidx: order.khaltiPidx || pidx,
                    status: order.status
                }
            });
        }

        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found for this payment',
                khaltiStatus: lookupData.status
            });
        }

        if (lookupData.status === 'Pending') {
            return res.json({
                success: false,
                message: 'Payment is still pending. Please wait or contact support.',
                status: 'Pending',
                orderId: order._id
            });
        }

        if (lookupData.status === 'User canceled' || lookupData.status === 'Expired') {
            if (order.status === 'Processing') {
                order.status = 'Cancelled';
                await restoreOrderStock(order);
                await revokeOrderLoyaltyPoints(order);
                await order.save();
            }

            return res.json({
                success: false,
                message: lookupData.status === 'Expired'
                    ? 'Payment link has expired. Please try again.'
                    : 'Payment was cancelled.',
                status: lookupData.status,
                orderId: order._id
            });
        }

        return res.json({
            success: false,
            message: `Payment status: ${lookupData.status}. Please contact support.`,
            status: lookupData.status,
            orderId: order._id
        });
    } catch (error) {
        console.error('Khalti verification error:', error);
        return handleKhaltiFetchError(res, error, getKhaltiConfig().gatewayUrl, 'Server error verifying payment');
    }
});

router.get('/receipt/:orderId', protect, async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
            return res.status(400).json({ success: false, message: 'Invalid order ID' });
        }
        const order = await Order.findById(req.params.orderId).populate('user', 'name email');
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        const ownerId = order.user && (order.user._id || order.user).toString();
        if (req.user.role !== 'admin' && ownerId !== req.user._id.toString()) {
            return res.status(403).json({ success: false, message: 'Not authorized to view this receipt' });
        }

        return res.json({
            success: true,
            order: {
                _id: order._id,
                user: order.user ? { name: order.user.name, email: order.user.email } : null,
                orderItems: order.orderItems,
                shippingAddress: order.shippingAddress,
                totalPrice: order.totalPrice,
                discount: order.discount || 0,
                promoCode: order.promoCode || '',
                paymentMethod: order.paymentMethod,
                isPaid: order.isPaid,
                paidAt: order.paidAt,
                createdAt: order.createdAt,
                khaltiTransactionId: order.khaltiTransactionId,
                khaltiPidx: order.khaltiPidx,
                status: order.status
            }
        });
    } catch (error) {
        console.error('Error fetching receipt:', error);
        return res.status(500).json({ success: false, message: 'Server error retrieving receipt' });
    }
});

module.exports = router;
