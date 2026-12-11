// controllers/productController.js
const Product = require('../models/product');
const Order = require('../models/order');
const Review = require('../models/Review');
const User = require('../models/user');
const jwt = require('jsonwebtoken');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const connectDB = require('../config/db');

// ─── GET ALL PRODUCTS ─────────────────────────────────────────────────────────

const getAllProducts = async (req, res) => {
    try {
        // Guarantee the DB is ready before querying.
        // connectDB() is idempotent: warm Lambdas return immediately, cold starts
        // await the cached Promise, and concurrent requests share the same Promise.
        await connectDB();

        const products = await Product.find({});
        // Cache at Vercel's edge for 1 hour; serve stale for up to 24 h while
        // the edge silently revalidates in the background (stale-while-revalidate).
        // This eliminates cold-start wait times for every visitor after the first.
        res.set('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
        res.json(products);
    } catch (error) {
        console.error('getAllProducts error:', error);
        // Surface DB connection failures as 503 so clients/monitors can distinguish
        // them from generic 500 application errors.
        if (
            error.name === 'MongoNetworkError' ||
            error.name === 'MongooseServerSelectionError' ||
            (error.name === 'MongooseError' && error.message.includes('timed out'))
        ) {
            return res.status(503).json({ message: 'Service Unavailable: Database connection failed' });
        }
        res.status(500).json({ message: 'Server Error' });
    }
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/**
 * Regex fallback: searches name, description, and category fields
 * case-insensitively. Returns matching available products.
 */
async function regexFallback(query) {
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    return Product.find({
        isAvailable: { $ne: false },
        $or: [
            { name: regex },
            { description: regex },
            { category: regex },
        ],
    });
}

/**
 * Calls the Gemini API with a strict JSON-only system prompt.
 * Returns an array of MongoDB _id strings ranked by relevance.
 * Rejects after AI_TIMEOUT_MS to trigger the fallback.
 */
const AI_TIMEOUT_MS = 7000; // 7 seconds

async function queryGeminiForIds(userQuery, catalog) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your_key_here') {
        throw new Error('GEMINI_API_KEY not configured — falling back to regex search.');
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
        model: 'gemini-2.5-flash',
        generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1, // Low temperature for deterministic ranking
        },
        systemInstruction: `You are a smart product-search engine for a bakery called CloudBake.
You will receive a JSON catalog of bakery products and a user's search query.
Your ONLY job is to return a JSON array of _id strings representing the most semantically relevant products, ordered from most to least relevant.
Rules:
- Output ONLY a raw JSON array of _id strings. No explanation, no markdown, no extra text.
- If no products are relevant, return an empty array [].
- Consider the semantic intent behind the query (e.g. "birthday" → cakes, "morning" → breads/pastries).
- Partial matches, synonyms, and related categories are acceptable.`,
    });

    const prompt = `CATALOG:\n${JSON.stringify(catalog)}\n\nUSER QUERY: "${userQuery}"\n\nReturn the JSON array of matching _id strings now:`;

    const aiPromise = model.generateContent(prompt);
    const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Gemini API timeout')), AI_TIMEOUT_MS)
    );

    const result = await Promise.race([aiPromise, timeoutPromise]);
    const text = result.response.text().trim();

    // Parse and validate the response
    let ids;
    try {
        ids = JSON.parse(text);
    } catch {
        // Sometimes the model wraps in a code block despite responseMimeType — strip it
        const match = text.match(/\[[\s\S]*\]/);
        if (!match) throw new Error('Gemini returned unparseable response');
        ids = JSON.parse(match[0]);
    }

    if (!Array.isArray(ids)) throw new Error('Gemini response was not an array');
    // Ensure all entries are strings (the model occasionally returns objects)
    return ids.filter((id) => typeof id === 'string');
}

// ─── SEARCH PRODUCTS ──────────────────────────────────────────────────────────

/**
 * @route   GET /api/products/search?q=...
 * @desc    AI-powered semantic product search with regex fallback
 * @access  Public
 */
const searchProducts = async (req, res) => {
    // Guarantee the DB is ready before any query branch runs.
    try {
        await connectDB();
    } catch (error) {
        console.error('searchProducts – DB connection error:', error);
        return res.status(503).json({ message: 'Service Unavailable: Database connection failed' });
    }

    const query = (req.query.q || '').trim();

    // Empty query → return all available products
    if (!query) {
        try {
            const products = await Product.find({ isAvailable: { $ne: false } });
            return res.json({ products, mode: 'all' });
        } catch (err) {
            return res.status(500).json({ message: 'Server Error' });
        }
    }

    // ── Step 1: Build the AI catalog (lightweight projection) ──────────────
    let allProducts;
    try {
        allProducts = await Product.find(
            { isAvailable: { $ne: false } },
            { _id: 1, name: 1, category: 1, description: 1 }
        ).lean();
    } catch (err) {
        console.error('searchProducts DB fetch error:', err);
        return res.status(500).json({ message: 'Server Error' });
    }

    // ── Step 2: Try AI search ──────────────────────────────────────────────
    let mode = 'ai';
    let resultProducts = [];

    try {
        const catalog = allProducts.map((p) => ({
            _id: p._id.toString(),
            name: p.name,
            category: p.category,
            description: p.description,
        }));

        const rankedIds = await queryGeminiForIds(query, catalog);

        if (rankedIds.length === 0) {
            // AI found nothing — return empty with ai mode so frontend can show "no results"
            return res.json({ products: [], mode: 'ai' });
        }

        // Fetch full product docs for the returned IDs, preserving AI-ranked order
        const fullProducts = await Product.find({ _id: { $in: rankedIds } }).lean();
        // Re-order to match AI ranking
        const productMap = new Map(fullProducts.map((p) => [p._id.toString(), p]));
        resultProducts = rankedIds
            .map((id) => productMap.get(id))
            .filter(Boolean); // Drop any IDs that didn't resolve

    } catch (aiError) {
        // ── Step 3: Regex fallback ─────────────────────────────────────────
        console.warn(`⚠️  AI search failed ("${query}"), using regex fallback. Reason: ${aiError.message}`);
        mode = 'fallback';
        try {
            resultProducts = await regexFallback(query);
        } catch (fallbackError) {
            console.error('searchProducts fallback error:', fallbackError);
            return res.status(500).json({ message: 'Server Error' });
        }
    }

    return res.json({ products: resultProducts, mode });
};

// ─── PERSONALIZED RECOMMENDATIONS (AI & ALGORITHMIC) ──────────────────────────

function isProductInStock(product) {
    if (product.isAvailable === false) return false;
    if (product.sellAsPiece || product.sellAsWhole) {
        return (product.sellAsPiece && (product.pieceStock || 0) > 0) ||
               (product.sellAsWhole && (product.wholeStock || 0) > 0);
    }
    return product.stock === undefined || product.stock > 0;
}

function getDefaultVariantAndPrice(product) {
    const hasPiece = Boolean(product.sellAsPiece && (product.pieceStock || 0) > 0);
    const hasWhole = Boolean(product.sellAsWhole && (product.wholeStock || 0) > 0);

    if (hasPiece) {
        return { defaultVariant: 'piece', defaultPrice: product.piecePrice || product.price || 0 };
    }
    if (hasWhole) {
        return { defaultVariant: 'whole', defaultPrice: product.wholePrice || product.price || 0 };
    }
    return { defaultVariant: '', defaultPrice: product.price || 0 };
}

function cleanProductName(name) {
    return String(name || '')
        .replace(/\s*\((piece|whole)\)\s*$/i, '')
        .trim()
        .toLowerCase();
}

function matchOrderItemToProduct(item, productById, productByCleanName) {
    if (item.product) {
        const byId = productById.get(item.product.toString());
        if (byId) return byId;
    }
    if (item.name) {
        return productByCleanName.get(cleanProductName(item.name)) || null;
    }
    return null;
}

async function computeGlobalOrderSignals(allProducts) {
    const productById = new Map(allProducts.map(p => [p._id.toString(), p]));
    const productByCleanName = new Map(allProducts.map(p => [cleanProductName(p.name), p]));

    const salesStats = new Map(); // productId -> { unitsSold, orderCount }
    const coOccurrence = new Map(); // productIdA -> Map(productIdB -> count)

    const orders = await Order.find({ status: { $ne: 'Cancelled' } })
        .select('orderItems')
        .lean();

    for (const order of orders) {
        const orderProductIds = [];
        for (const item of order.orderItems || []) {
            const matched = matchOrderItemToProduct(item, productById, productByCleanName);
            if (!matched) continue;
            const pid = matched._id.toString();
            const qty = Math.max(1, Number(item.qty) || 1);

            const prev = salesStats.get(pid) || { unitsSold: 0, orderCount: 0 };
            prev.unitsSold += qty;
            prev.orderCount += 1;
            salesStats.set(pid, prev);

            if (!orderProductIds.includes(pid)) {
                orderProductIds.push(pid);
            }
        }

        // Track co-purchased products within the same order
        for (let i = 0; i < orderProductIds.length; i++) {
            for (let j = 0; j < orderProductIds.length; j++) {
                if (i === j) continue;
                const a = orderProductIds[i];
                const b = orderProductIds[j];
                if (!coOccurrence.has(a)) coOccurrence.set(a, new Map());
                const inner = coOccurrence.get(a);
                inner.set(b, (inner.get(b) || 0) + 1);
            }
        }
    }

    return { productById, productByCleanName, salesStats, coOccurrence };
}

/**
 * @route   GET /api/products/recommendations/personalized
 * @desc    Two-stage recommendations:
 *          - First-time user (0 past orders): recommends real best-sellers from MongoDB orders
 *          - Repeat customer (1+ past orders): progressively adapts to past order frequency,
 *            recency, category affinity, co-purchased items, and reviews
 * @access  Public / Optional Auth
 */
const getPersonalizedRecommendations = async (req, res) => {
    try {
        await connectDB();

        // Check for optional Bearer token to identify the logged-in user
        let user = null;
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            try {
                const token = req.headers.authorization.split(' ')[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
                user = await User.findById(decoded.id).select('-password');
            } catch (err) {
                user = null;
            }
        }

        const limit = Math.min(12, Math.max(1, parseInt(req.query.limit, 10) || 6));
        const excludeIds = new Set(
            (req.query.excludeIds || '').split(',').map(s => s.trim()).filter(Boolean)
        );
        const cartIds = (req.query.cartIds || '').split(',').map(s => s.trim()).filter(Boolean);

        // Fetch active products
        const allProducts = await Product.find({ isAvailable: { $ne: false } }).lean();
        if (!allProducts || allProducts.length === 0) {
            return res.json({
                success: true,
                mode: 'bestsellers',
                personalized: false,
                orderCount: 0,
                recommendations: []
            });
        }

        const {
            productById,
            productByCleanName,
            salesStats,
            coOccurrence
        } = await computeGlobalOrderSignals(allProducts);

        const COMPLEMENTARY_MAP = {
            'Cakes': ['Pastries', 'Donuts'],
            'Pastries': ['Cakes', 'Breads'],
            'Donuts': ['Pastries', 'Cakes'],
            'Breads': ['Pastries', 'Seasonal'],
            'Seasonal': ['Cakes', 'Pastries']
        };

        // Gather live cart category & co-purchase context (if called from cart/checkout)
        const cartCategories = new Set();
        const cartCoPurchaseScores = new Map();
        for (const cId of cartIds) {
            const cartProd = productById.get(cId);
            if (cartProd?.category) cartCategories.add(cartProd.category);
            const peers = coOccurrence.get(cId);
            if (peers) {
                for (const [peerId, cnt] of peers.entries()) {
                    cartCoPurchaseScores.set(peerId, (cartCoPurchaseScores.get(peerId) || 0) + cnt);
                }
            }
        }

        // Gather authenticated customer's real purchase & review history
        let userOrders = [];
        const productPurchaseHistory = new Map(); // pid -> { timesOrdered, totalUnits, recencyScore }
        const categoryScores = {
            'Cakes': 0,
            'Pastries': 0,
            'Donuts': 0,
            'Breads': 0,
            'Seasonal': 0
        };
        const userCoPurchaseScores = new Map();
        const userReviewScores = new Map(); // pid -> rating

        if (user) {
            userOrders = await Order.find({
                user: user._id,
                status: { $ne: 'Cancelled' }
            }).sort({ createdAt: -1 }).lean();

            userOrders.forEach((order, orderIdx) => {
                // Most recent orders get stronger weight (exponential decay)
                const recencyDecay = Math.pow(0.85, orderIdx);

                for (const item of order.orderItems || []) {
                    const prod = matchOrderItemToProduct(item, productById, productByCleanName);
                    if (!prod) continue;

                    const pid = prod._id.toString();
                    const qty = Math.max(1, Number(item.qty) || 1);

                    const hist = productPurchaseHistory.get(pid) || {
                        timesOrdered: 0,
                        totalUnits: 0,
                        recencyScore: 0
                    };
                    hist.timesOrdered += 1;
                    hist.totalUnits += qty;
                    hist.recencyScore += qty * recencyDecay;
                    productPurchaseHistory.set(pid, hist);

                    if (prod.category && categoryScores[prod.category] !== undefined) {
                        categoryScores[prod.category] += qty * 25 * recencyDecay;
                    }

                    // Co-purchase boost from global order patterns
                    const peers = coOccurrence.get(pid);
                    if (peers) {
                        for (const [peerId, cnt] of peers.entries()) {
                            userCoPurchaseScores.set(
                                peerId,
                                (userCoPurchaseScores.get(peerId) || 0) + cnt * recencyDecay
                            );
                        }
                    }
                }
            });

            const userReviews = await Review.find({ user: user._id }).lean();
            for (const rev of userReviews) {
                const pid = rev.product.toString();
                userReviewScores.set(pid, rev.rating);
                const prod = productById.get(pid);
                if (prod && prod.category && categoryScores[prod.category] !== undefined && rev.rating >= 4) {
                    categoryScores[prod.category] += rev.rating * 4;
                }
            }
        }

        const orderCount = userOrders.length;
        const isReturningUser = orderCount > 0;

        // Top preferred category for returning users
        let topCategory = null;
        let highestCategoryScore = 0;
        for (const [cat, score] of Object.entries(categoryScores)) {
            if (score > highestCategoryScore) {
                highestCategoryScore = score;
                topCategory = cat;
            }
        }

        // Progressive multiplier: stronger personalization as user orders again and again
        const repeatStrength = isReturningUser
            ? Math.min(2.5, 1 + (orderCount - 1) * 0.35)
            : 0;

        const candidateProducts = allProducts.filter(p => {
            if (!isProductInStock(p)) return false;
            if (excludeIds.has(p._id.toString())) return false;
            return true;
        });

        const scoredProducts = candidateProducts.map(p => {
            const pid = p._id.toString();
            const stats = salesStats.get(pid) || { unitsSold: 0, orderCount: 0 };
            const { defaultVariant, defaultPrice } = getDefaultVariantAndPrice(p);

            // Global best-seller base score (only count real ratings when numReviews > 0)
            const effectiveRating = (p.numReviews || 0) > 0 ? (p.rating || 0) : 0;
            const bestSellerScore =
                (stats.unitsSold * 25) +
                (stats.orderCount * 15) +
                (effectiveRating * 4) +
                (Math.min(p.numReviews || 0, 10) * 2) +
                (p.isSpecial ? 6 : 0);

            // Live cart pairing bonus (when called from cart or checkout)
            let cartPairingBoost = 0;
            if (cartCategories.size > 0) {
                if (cartCategories.has(p.category)) cartPairingBoost += 12;
                for (const cCat of cartCategories) {
                    if ((COMPLEMENTARY_MAP[cCat] || []).includes(p.category)) {
                        cartPairingBoost += 15;
                    }
                }
                cartPairingBoost += (cartCoPurchaseScores.get(pid) || 0) * 10;
            }

            let score = 0;
            let reason = 'Bakery Favorite';
            let tag = 'Popular';

            if (!isReturningUser) {
                // ── STAGE 1: First-time user -> Recommend global Best-Sellers ──
                score = bestSellerScore + cartPairingBoost;

                if (stats.unitsSold > 0) {
                    tag = 'Best Seller';
                    reason = stats.orderCount > 1
                        ? `Most ordered (${stats.unitsSold} sold)`
                        : 'Popular with CloudBake customers';
                } else if (cartPairingBoost > 0) {
                    tag = 'Pairs Well';
                    reason = 'Pairs deliciously with your cart';
                } else if ((p.numReviews || 0) > 0 && p.rating >= 4.5) {
                    tag = 'Top Rated';
                    reason = 'Highest-rated bakery favorite';
                } else if (p.isSpecial) {
                    tag = 'Chef Special';
                    reason = "Chef's special recommendation";
                } else {
                    tag = 'Popular';
                    reason = `Customer favorite in ${p.category}`;
                }
            } else {
                // ── STAGE 2: Repeat customer -> Progressive personalization from past orders ──
                const hist = productPurchaseHistory.get(pid);
                const catAffinity = categoryScores[p.category] || 0;
                const coScore = userCoPurchaseScores.get(pid) || 0;
                const userRating = userReviewScores.get(pid);

                // Blend shrinking global weight + growing personal history weight
                let personalScore = 0;

                if (hist) {
                    // Past purchased items: stronger as they order it repeatedly & recently
                    personalScore += (hist.timesOrdered * 45 + hist.recencyScore * 30) * repeatStrength;
                }

                if (catAffinity > 0) {
                    personalScore += Math.min(catAffinity, 120) * repeatStrength;
                }

                if (topCategory && COMPLEMENTARY_MAP[topCategory]?.includes(p.category)) {
                    personalScore += 28 * repeatStrength;
                }

                if (coScore > 0) {
                    personalScore += coScore * 22 * repeatStrength;
                }

                if (userRating !== undefined) {
                    if (userRating >= 4) personalScore += userRating * 8;
                    else if (userRating <= 2) personalScore -= 60; // Avoid items user rated poorly
                }

                score = (bestSellerScore * 0.25) + personalScore + cartPairingBoost;

                if (hist && hist.timesOrdered >= 2) {
                    tag = 'Your Favorite';
                    reason = `Ordered ${hist.timesOrdered} times by you`;
                } else if (hist) {
                    tag = 'Order Again';
                    reason = 'Based on your past order';
                } else if (coScore > 0) {
                    tag = 'Bought Together';
                    reason = 'Often ordered with your favorites';
                } else if (catAffinity > 0) {
                    tag = 'For You';
                    reason = `Because you love ${p.category}`;
                } else if (topCategory && COMPLEMENTARY_MAP[topCategory]?.includes(p.category)) {
                    tag = 'Pairs Well';
                    reason = `Pairs well with your taste for ${topCategory}`;
                } else if (stats.unitsSold > 0) {
                    tag = 'Best Seller';
                    reason = 'Popular best seller you have not tried yet';
                } else {
                    tag = 'Recommended';
                    reason = `Picked from our ${p.category} menu`;
                }
            }

            return {
                ...p,
                defaultVariant,
                defaultPrice,
                unitsSold: stats.unitsSold,
                score,
                recommendationReason: reason,
                affinityTag: tag
            };
        });

        scoredProducts.sort((a, b) => b.score - a.score);

        // Keep category diversity so one category doesn't fill all slots unnecessarily
        const categoryCounts = {};
        const finalRecommendations = [];
        const maxPerCategory = Math.max(2, Math.ceil(limit / 2));

        for (const item of scoredProducts) {
            const cnt = categoryCounts[item.category] || 0;
            if (cnt < maxPerCategory || finalRecommendations.length < Math.min(4, limit)) {
                categoryCounts[item.category] = cnt + 1;
                finalRecommendations.push(item);
            }
            if (finalRecommendations.length >= limit) break;
        }

        // Fill remaining slots if diversity cap skipped items and we haven't reached limit
        if (finalRecommendations.length < limit) {
            const chosenIds = new Set(finalRecommendations.map(i => i._id.toString()));
            for (const item of scoredProducts) {
                if (!chosenIds.has(item._id.toString())) {
                    finalRecommendations.push(item);
                    if (finalRecommendations.length >= limit) break;
                }
            }
        }

        res.json({
            success: true,
            mode: isReturningUser ? 'personalized' : 'bestsellers',
            personalized: isReturningUser,
            orderCount,
            topCategory: isReturningUser ? (topCategory || null) : null,
            recommendations: finalRecommendations
        });

    } catch (error) {
        console.error('Error generating recommendations:', error);
        res.status(500).json({ success: false, message: 'Server error generating recommendations' });
    }
};

// ─── PRODUCT RATING AND REVIEWS ───────────────────────────────────────────────

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @route   GET /api/products/reviews/recent
 * @desc    Fetch recent verified customer reviews for homepage display
 * @access  Public
 */
const getRecentReviews = async (req, res) => {
    try {
        await connectDB();
        const reviews = await Review.find()
            .populate('product', 'name')
            .sort({ createdAt: -1 })
            .limit(6)
            .lean();

        res.json({ success: true, reviews });
    } catch (error) {
        console.error('Error fetching recent reviews:', error);
        res.status(500).json({ success: false, message: 'Server error retrieving recent reviews' });
    }
};

/**
 * @route   GET /api/products/:id/reviews
 * @desc    Fetch all customer reviews for a product
 * @access  Public
 */
const getProductReviews = async (req, res) => {
    try {
        await connectDB();
        const productId = req.params.id;

        const product = await Product.findById(productId).select('name rating numReviews');
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        const reviews = await Review.find({ product: productId })
            .sort({ createdAt: -1 })
            .lean();

        res.json({
            success: true,
            productId: product._id,
            productName: product.name,
            averageRating: reviews.length > 0 ? product.rating : 0,
            numReviews: reviews.length,
            reviews
        });
    } catch (error) {
        console.error('Error fetching reviews:', error);
        res.status(500).json({ success: false, message: 'Server error retrieving reviews' });
    }
};

/**
 * @route   GET /api/products/:id/can-review
 * @desc    Check whether logged-in customer is eligible to review (verified purchase check)
 * @access  Protected
 */
const checkCanReview = async (req, res) => {
    try {
        await connectDB();
        const productId = req.params.id;
        const userId = req.user._id;

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        // Verify the customer has purchased this product in a confirmed or active order
        const purchase = await Order.findOne({
            user: userId,
            status: { $in: ['Processing', 'Confirmed', 'Out for Delivery', 'Delivered'] },
            $or: [
                { 'orderItems.product': productId },
                { 'orderItems.name': new RegExp(`^${escapeRegex(product.name)}`, 'i') }
            ]
        });

        // Check if user has already submitted a review for this product
        const existingReview = await Review.findOne({ product: productId, user: userId }).lean();

        res.json({
            success: true,
            canReview: Boolean(purchase),
            hasReviewed: Boolean(existingReview),
            existingReview: existingReview || null
        });
    } catch (error) {
        console.error('Error checking review eligibility:', error);
        res.status(500).json({ success: false, message: 'Server error checking eligibility' });
    }
};

/**
 * @route   POST /api/products/:id/reviews
 * @desc    Submit or update a rating & review (Verified purchasers only)
 * @access  Protected
 */
const addOrUpdateReview = async (req, res) => {
    try {
        await connectDB();
        const productId = req.params.id;
        const userId = req.user._id;
        const { rating, comment } = req.body;

        const numRating = Number(rating);
        if (!numRating || numRating < 1 || numRating > 5) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a valid rating between 1 and 5 stars.'
            });
        }

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        // 1. Verified Purchase Check: Must have a completed or active order containing this product
        const purchase = await Order.findOne({
            user: userId,
            status: { $in: ['Processing', 'Confirmed', 'Out for Delivery', 'Delivered'] },
            $or: [
                { 'orderItems.product': productId },
                { 'orderItems.name': new RegExp(`^${escapeRegex(product.name)}`, 'i') }
            ]
        });

        if (!purchase) {
            return res.status(403).json({
                success: false,
                message: 'Verified buyers only: You can only rate and review products you have purchased.'
            });
        }

        // 2. Create or update the review
        let review = await Review.findOne({ product: productId, user: userId });
        const isUpdate = Boolean(review);

        if (review) {
            review.rating = numRating;
            review.comment = comment ? comment.trim() : '';
            review.userName = req.user.name || review.userName || 'Customer';
            await review.save();
        } else {
            review = await Review.create({
                product: productId,
                user: userId,
                userName: req.user.name || 'Customer',
                rating: numRating,
                comment: comment ? comment.trim() : ''
            });
        }

        // 3. Automatically calculate and update the average product rating in the database
        const allReviews = await Review.find({ product: productId });
        const numReviews = allReviews.length;
        const totalRatingSum = allReviews.reduce((sum, r) => sum + r.rating, 0);
        const avgRating = parseFloat((totalRatingSum / numReviews).toFixed(1));

        product.rating = avgRating;
        product.numReviews = numReviews;
        await product.save();

        res.status(isUpdate ? 200 : 201).json({
            success: true,
            message: isUpdate ? 'Your review has been updated successfully.' : 'Thank you! Your review has been submitted.',
            review,
            newRating: avgRating,
            numReviews
        });

    } catch (error) {
        console.error('Error submitting review:', error);
        res.status(500).json({ success: false, message: 'Server error submitting review' });
    }
};

// ─── EXPORTS ──────────────────────────────────────────────────────────────────

module.exports = {
    getAllProducts,
    searchProducts,
    getPersonalizedRecommendations,
    getRecentReviews,
    getProductReviews,
    checkCanReview,
    addOrUpdateReview
};
