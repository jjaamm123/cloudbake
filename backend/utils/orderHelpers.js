const Product = require('../models/product');
const User = require('../models/user');
const { getTierFromPoints } = require('./loyalty');

const ALLOWED_ORDER_STATUSES = [
    'Processing',
    'Confirmed',
    'Out for Delivery',
    'Delivered',
    'Cancelled'
];

function getStockField(variant) {
    if (variant === 'piece') return 'pieceStock';
    if (variant === 'whole') return 'wholeStock';
    return 'stock';
}

function getAuthoritativeUnitPrice(product, variant) {
    if (variant === 'piece') {
        if (!product.sellAsPiece && !(product.piecePrice > 0)) {
            const err = new Error(`${product.name} is not available as a piece.`);
            err.statusCode = 400;
            throw err;
        }
        return Number(product.piecePrice) || 0;
    }
    if (variant === 'whole') {
        if (!product.sellAsWhole && !(product.wholePrice > 0)) {
            const err = new Error(`${product.name} is not available as a whole cake.`);
            err.statusCode = 400;
            throw err;
        }
        return Number(product.wholePrice) || 0;
    }
    return Number(product.price) || 0;
}

async function resolveAndPriceOrderItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        const err = new Error('No order items provided.');
        err.statusCode = 400;
        throw err;
    }

    const resolvedItems = [];
    let subtotal = 0;

    for (const raw of rawItems) {
        const qty = Number(raw?.qty);
        if (!Number.isInteger(qty) || qty < 1) {
            const err = new Error(`Invalid quantity for item ${raw?.name || 'unknown'}.`);
            err.statusCode = 400;
            throw err;
        }

        const variant = raw?.variant === 'piece' || raw?.variant === 'whole' ? raw.variant : '';
        let product = null;
        if (raw?.product && /^[0-9a-fA-F]{24}$/.test(String(raw.product))) {
            product = await Product.findById(raw.product);
        }
        if (!product && raw?.name) {
            const cleanName = String(raw.name).replace(/\s*\((piece|whole)\)\s*$/i, '').trim();
            product = await Product.findOne({ name: cleanName }) || await Product.findOne({ name: raw.name });
        }

        if (!product) {
            const err = new Error(`Product ${raw?.name || raw?.product || ''} not found in database.`);
            err.statusCode = 400;
            throw err;
        }
        if (product.isAvailable === false) {
            const err = new Error(`${product.name} is currently unavailable.`);
            err.statusCode = 400;
            throw err;
        }

        const unitPrice = getAuthoritativeUnitPrice(product, variant);
        const variantSuffix = variant === 'piece' ? ' (Piece)' : variant === 'whole' ? ' (Whole)' : '';
        const canonicalName = raw?.name && String(raw.name).trim()
            ? String(raw.name).trim()
            : `${product.name}${variantSuffix}`;

        subtotal += unitPrice * qty;
        resolvedItems.push({
            product: product._id.toString(),
            name: canonicalName,
            image: product.image || raw?.image || '',
            price: unitPrice,
            qty,
            variant
        });
    }

    return { resolvedItems, subtotal };
}

async function decrementOrderStockAtomic(orderItems) {
    // Aggregate duplicate cart lines sharing the same product + variant before decrementing
    const deductions = new Map();
    for (const item of orderItems) {
        const stockField = getStockField(item.variant);
        const key = `${item.product}:${stockField}`;
        const existing = deductions.get(key);
        if (existing) {
            existing.qty += item.qty;
        } else {
            deductions.set(key, {
                productId: item.product,
                stockField,
                name: item.name,
                variant: item.variant,
                qty: item.qty
            });
        }
    }

    const applied = [];
    for (const entry of deductions.values()) {
        const updated = await Product.findOneAndUpdate(
            { _id: entry.productId, [entry.stockField]: { $gte: entry.qty } },
            { $inc: { [entry.stockField]: -entry.qty } },
            { new: true }
        );

        if (!updated) {
            // Roll back any prior deductions in this checkout before failing
            for (const prev of applied) {
                await Product.findByIdAndUpdate(prev.productId, {
                    $inc: { [prev.stockField]: prev.qty }
                });
            }
            const prod = await Product.findById(entry.productId).lean();
            const avail = prod ? (prod[entry.stockField] || 0) : 0;
            const err = new Error(
                `Not enough stock for ${entry.name}${entry.variant ? ` (${entry.variant})` : ''}. Only ${avail} available.`
            );
            err.statusCode = 400;
            throw err;
        }

        applied.push(entry);
    }
}

async function restoreOrderStock(order) {
    if (!order || order.stockRestored) return false;

    for (const item of order.orderItems || []) {
        if (!item.product) continue;
        const stockField = getStockField(item.variant);
        await Product.findByIdAndUpdate(item.product, {
            $inc: { [stockField]: item.qty }
        });
    }

    order.stockRestored = true;
    return true;
}

async function awardOrderLoyaltyPoints(order) {
    if (!order || !order.user || order.pointsAwarded) return 0;

    const pointsEarned = Math.floor((Number(order.totalPrice) || 0) / 10);
    const user = await User.findById(order.user);
    if (user && pointsEarned > 0) {
        user.points = (user.points || 0) + pointsEarned;
        user.tier = getTierFromPoints(user.points);
        await user.save();
    }

    order.pointsAwarded = true;
    order.pointsAmount = pointsEarned;
    return pointsEarned;
}

async function revokeOrderLoyaltyPoints(order) {
    if (!order || !order.user || !order.pointsAwarded) return 0;

    const toRevoke = Number(order.pointsAmount) || Math.floor((Number(order.totalPrice) || 0) / 10);
    const user = await User.findById(order.user);
    if (user && toRevoke > 0) {
        user.points = Math.max(0, (user.points || 0) - toRevoke);
        user.tier = getTierFromPoints(user.points);
        await user.save();
    }

    order.pointsAwarded = false;
    return toRevoke;
}

async function applyOrderStatusTransition(order, nextStatus) {
    if (!ALLOWED_ORDER_STATUSES.includes(nextStatus)) {
        const err = new Error(`Invalid status. Must be one of: ${ALLOWED_ORDER_STATUSES.join(', ')}`);
        err.statusCode = 400;
        throw err;
    }

    if (order.status === 'Cancelled' && nextStatus !== 'Cancelled') {
        const err = new Error('Cannot reactivate a cancelled order once stock has been restored.');
        err.statusCode = 400;
        throw err;
    }

    order.status = nextStatus;

    if (nextStatus === 'Delivered') {
        order.isDelivered = true;
        order.deliveredAt = order.deliveredAt || new Date();
        await awardOrderLoyaltyPoints(order);
    } else if (nextStatus === 'Cancelled') {
        order.isDelivered = false;
        await restoreOrderStock(order);
        await revokeOrderLoyaltyPoints(order);
    }

    return await order.save();
}

module.exports = {
    ALLOWED_ORDER_STATUSES,
    getStockField,
    resolveAndPriceOrderItems,
    decrementOrderStockAtomic,
    restoreOrderStock,
    awardOrderLoyaltyPoints,
    revokeOrderLoyaltyPoints,
    applyOrderStatusTransition
};
