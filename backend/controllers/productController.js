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

/**
 * @route   GET /api/products/recommendations/personalized
 * @desc    Personalized "Just For You" recommendations based on purchases, browsing, & ratings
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
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                user = await User.findById(decoded.id).select('-password');
            } catch (err) {
                user = null; // Ignore invalid or expired token gracefully
            }
        }

        // Fetch all active products
        const allProducts = await Product.find({ isAvailable: { $ne: false } }).lean();
        if (!allProducts || allProducts.length === 0) {
            return res.json({ success: true, personalized: false, recommendations: [] });
        }

        // Parse recently viewed product IDs passed from client browsing history
        let viewedIds = [];
        if (req.query.viewedIds) {
            try {
                viewedIds = req.query.viewedIds.split(',').map(s => s.trim()).filter(Boolean);
            } catch (e) {
                viewedIds = [];
            }
        }

        const categoryScores = {
            'Cakes': 0,
            'Pastries': 0,
            'Donuts': 0,
            'Breads': 0,
            'Seasonal': 0
        };

        const purchasedProductIds = new Set();
        const COMPLEMENTARY_MAP = {
            'Cakes': ['Pastries', 'Donuts'],
            'Pastries': ['Cakes', 'Breads'],
            'Donuts': ['Pastries', 'Cakes'],
            'Breads': ['Pastries', 'Seasonal'],
            'Seasonal': ['Cakes', 'Pastries']
        };

        let hasHistory = false;

        // 1. Gather purchase history if authenticated
        if (user) {
            const userOrders = await Order.find({
                user: user._id,
                status: { $ne: 'Cancelled' }
            }).lean();

            if (userOrders.length > 0) {
                hasHistory = true;
                userOrders.forEach(order => {
                    (order.orderItems || []).forEach(item => {
                        if (item.product) {
                            purchasedProductIds.add(item.product.toString());
                        }
                        // Find product to record category interest
                        const prod = allProducts.find(p =>
                            (item.product && p._id.toString() === item.product.toString()) ||
                            (item.name && p.name.toLowerCase() === item.name.toLowerCase())
                        );
                        if (prod && prod.category && categoryScores[prod.category] !== undefined) {
                            categoryScores[prod.category] += (item.qty || 1) * 20;
                        }
                    });
                });
            }

            // Also check customer's past 4-5 star reviews
            const userReviews = await Review.find({ user: user._id, rating: { $gte: 4 } }).lean();
            userReviews.forEach(rev => {
                const prod = allProducts.find(p => p._id.toString() === rev.product.toString());
                if (prod && prod.category && categoryScores[prod.category] !== undefined) {
                    categoryScores[prod.category] += rev.rating * 5;
                    hasHistory = true;
                }
            });
        }

        // 2. Incorporate client-side browsing history (viewedIds)
        if (viewedIds.length > 0) {
            viewedIds.forEach((vId, idx) => {
                const prod = allProducts.find(p => p._id.toString() === vId);
                if (prod && prod.category && categoryScores[prod.category] !== undefined) {
                    // More recently viewed products carry higher weight
                    const weight = Math.max(5, 20 - (idx * 3));
                    categoryScores[prod.category] += weight;
                    hasHistory = true;
                }
            });
        }

        // 3. Compute top category preference
        let topCategory = null;
        let highestCategoryScore = 0;
        for (const [cat, score] of Object.entries(categoryScores)) {
            if (score > highestCategoryScore) {
                highestCategoryScore = score;
                topCategory = cat;
            }
        }

        // 4. Score each candidate product
        const scoredProducts = allProducts.map(p => {
            const pIdStr = p._id.toString();
            let score = 0;
            let reason = 'Bakery Favorite';
            let tag = 'Popular';

            // Base quality score from rating and review count
            score += (p.rating || 4.5) * 6; // up to 30 pts
            score += Math.min(p.numReviews || 0, 10) * 2; // up to 20 pts
            if (p.isSpecial) score += 12;

            if (hasHistory) {
                const catScore = categoryScores[p.category] || 0;
                if (catScore > 0) {
                    score += Math.min(catScore, 60);
                    reason = `Because you love ${p.category}`;
                    tag = 'Just For You';
                }

                // Complementary category boost
                if (topCategory && COMPLEMENTARY_MAP[topCategory]?.includes(p.category)) {
                    score += 25;
                    if (reason === 'Bakery Favorite') {
                        reason = `Pairs deliciously with your taste for ${topCategory}`;
                        tag = 'Perfect Pairing';
                    }
                }

                // If user has already purchased this item, offer it as a favorite re-order
                if (purchasedProductIds.has(pIdStr)) {
                    score += 15;
                    reason = 'Based on your previous orders';
                    tag = 'Order Again';
                } else if (catScore > 0) {
                    // Discovery bonus for new items in favorite category
                    score += 20;
                    reason = `Handpicked treat in ${p.category} you might love`;
                    tag = 'Recommended';
                }
            } else {
                // Cold-start for brand new guests
                if (p.rating >= 4.7) {
                    reason = 'Top-rated bakery favorite';
                    tag = 'Best Seller';
                } else if (p.isSpecial) {
                    reason = "Chef's special recommendation";
                    tag = 'Special';
                } else {
                    reason = `Popular in ${p.category}`;
                    tag = 'Trending';
                }
            }

            return {
                ...p,
                score,
                recommendationReason: reason,
                affinityTag: tag
            };
        });

        // 5. Sort by descending score
        scoredProducts.sort((a, b) => b.score - a.score);

        // Ensure category diversity: at most 3 items from any single category in top 6
        const categoryCounts = {};
        const finalRecommendations = [];
        for (const item of scoredProducts) {
            categoryCounts[item.category] = (categoryCounts[item.category] || 0);
            if (categoryCounts[item.category] < 3 || finalRecommendations.length < 4) {
                categoryCounts[item.category]++;
                finalRecommendations.push(item);
            }
            if (finalRecommendations.length >= 6) break;
        }

        res.json({
            success: true,
            personalized: hasHistory,
            topCategory: topCategory || null,
            recommendations: finalRecommendations
        });

    } catch (error) {
        console.error('Error generating recommendations:', error);
        res.status(500).json({ success: false, message: 'Server error generating recommendations' });
    }
};

// ─── PRODUCT RATING AND REVIEWS ───────────────────────────────────────────────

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
            averageRating: product.rating || 4.5,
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
                { 'orderItems.name': new RegExp(`^${product.name}`, 'i') }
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
                { 'orderItems.name': new RegExp(`^${product.name}`, 'i') }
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
    getProductReviews,
    checkCanReview,
    addOrUpdateReview
};
