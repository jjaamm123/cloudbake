// controllers/productController.js
const Product = require('../models/product');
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

// ─── EXPORTS ──────────────────────────────────────────────────────────────────

module.exports = {
    getAllProducts,
    searchProducts,
};
