// controllers/productController.js
const Product = require('../models/product');
const Order = require('../models/order');
const Review = require('../models/Review');
const User = require('../models/user');
const jwt = require('jsonwebtoken');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const connectDB = require('../config/db');

const getAllProducts = async (req, res) => {
    try {
        await connectDB();

        const products = await Product.find({});
        res.set('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
        res.json(products);
    } catch (error) {
        console.error('getAllProducts error:', error);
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

const FALLBACK_STOP_WORDS = new Set([
    'a', 'an', 'the', 'to', 'for', 'of', 'with', 'and', 'or', 'in', 'on',
    'is', 'are', 'some', 'something', 'anything', 'item', 'items', 'treat',
    'treats', 'dessert', 'desserts', 'snack', 'snacks', 'sweet', 'sweets',
    'bakery', 'tasty', 'yummy', 'delicious', 'food', 'buy', 'get', 'want',
    'need', 'looking', 'good', 'best', 'nice', 'me', 'under', 'below', 'less',
    'than', 'above', 'over', 'more', 'max', 'rs', 'npr', 'price', 'budget',
    'cheap', 'affordable', 'nut', 'free', 'without', 'no',
]);

const FALLBACK_INTENT_HINTS = {
    gift: ['box', 'assorted', 'macaron', 'cake', 'special'],
    gifts: ['box', 'assorted', 'macaron', 'cake', 'special'],
    present: ['box', 'assorted', 'macaron', 'cake', 'special'],
    birthday: ['cake', 'sponge', 'velvet', 'fudge', 'special'],
    party: ['cake', 'donuts', 'macaron', 'brownie'],
    celebration: ['cake', 'macaron', 'special'],
    morning: ['croissant', 'muffin', 'danish', 'bread', 'loaf'],
    breakfast: ['croissant', 'muffin', 'danish', 'bread', 'loaf'],
    fruity: ['berry', 'berries', 'blueberry', 'lemon', 'tart'],
    fruit: ['berry', 'berries', 'blueberry', 'lemon', 'tart'],
};

const ALLERGEN_NUT_REGEX = /\b(walnut|walnuts|almond|almonds|pistachio|pistachios|peanut|peanuts|hazelnut|hazelnuts|pecan|pecans|cashew|cashews|nut|nuts)\b/i;

function expandKeywordVariants(token) {
    const variants = [token];
    if (token.length > 4 && token.endsWith('ies')) {
        variants.push(`${token.slice(0, -3)}y`);
    } else if (token.length > 3 && token.endsWith('s')) {
        variants.push(token.slice(0, -1));
    }
    return variants;
}

function levenshteinBounded(a, b, maxDist) {
    if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const curr = [i];
        let rowMin = curr[0];
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
            curr.push(val);
            if (val < rowMin) rowMin = val;
        }
        if (rowMin > maxDist) return maxDist + 1;
        prev = curr;
    }
    return prev[b.length];
}

function matchesFuzzyWord(keyword, words) {
    if (keyword.length < 4) return false;
    const maxDist = keyword.length >= 7 ? 2 : 1;
    return words.some((w) => w.length >= 4 && levenshteinBounded(keyword, w, maxDist) <= maxDist);
}

function getAvailablePrices(product) {
    const prices = [];
    if (product.sellAsPiece && (product.pieceStock || 0) > 0 && product.piecePrice > 0) {
        prices.push(product.piecePrice);
    }
    if (product.sellAsWhole && (product.wholeStock || 0) > 0 && product.wholePrice > 0) {
        prices.push(product.wholePrice);
    }
    if (prices.length === 0 && product.price > 0) {
        prices.push(product.price);
    }
    return prices;
}

const STRICT_DIETARY_PATTERNS = [
    /\bvegan\b/i,
    /\bgluten[- ]?free\b/i,
    /\bdairy[- ]?free\b/i,
    /\begg[- ]?(?:free|less)\b/i,
    /\bketo\b/i,
];

function parseFallbackConstraints(normalized) {
    let maxPrice = null;
    let minPrice = null;

    const underMatch = normalized.match(/\b(?:under|below|less than|max|up to)\s*(?:rs\.?|npr)?\s*(\d+)\b/i);
    if (underMatch) maxPrice = Number(underMatch[1]);

    const overMatch = normalized.match(/\b(?:above|over|more than|min|at least)\s*(?:rs\.?|npr)?\s*(\d+)\b/i);
    if (overMatch) minPrice = Number(overMatch[1]);

    if (maxPrice === null && /\b(cheap|budget|affordable)\b/i.test(normalized)) {
        maxPrice = 250;
    }

    const excludeNuts = /\b(?:nut[- ]?free|no nuts?|without nuts?)\b/i.test(normalized);
    const excludeSugar = /\b(?:sugar[- ]?free|no sugar|without sugar)\b/i.test(normalized);
    const strictDietary = STRICT_DIETARY_PATTERNS.filter((re) => re.test(normalized));
    const wantsPiece = /\b(?:piece|slice|single)\b/i.test(normalized);
    const wantsWhole = /\b(?:whole)\b/i.test(normalized);

    return { maxPrice, minPrice, excludeNuts, excludeSugar, strictDietary, wantsPiece, wantsWhole };
}

/**
 * Tokenized, fuzzy, price- and constraint-aware fallback when Gemini is unavailable.
 */
async function regexFallback(query, preloadedProducts = null) {
    const normalized = String(query || '').trim().toLowerCase();
    if (!normalized) return [];

    const products = preloadedProducts || (await Product.find({ isAvailable: { $ne: false } }).lean());
    const constraints = parseFallbackConstraints(normalized);
    const hasPriceConstraint = constraints.maxPrice !== null || constraints.minPrice !== null;

    const rawTokens = normalized.match(/[a-z0-9]+/g) || [];
    const keywords = rawTokens.filter(
        (t) => !FALLBACK_STOP_WORDS.has(t) && !/^\d+$/.test(t) && !(constraints.excludeSugar && t === 'sugar')
    );

    const hintTerms = new Set();
    for (const kw of keywords) {
        for (const hint of FALLBACK_INTENT_HINTS[kw] || []) {
            hintTerms.add(hint);
        }
    }

    const phraseRegex = new RegExp(escapeRegex(normalized), 'i');

    const scored = products
        .map((product) => {
            const name = String(product.name || '').toLowerCase();
            const category = String(product.category || '').toLowerCase();
            const description = String(product.description || '').toLowerCase();
            const combinedText = `${name} ${category} ${description}`;

            if (constraints.excludeNuts && ALLERGEN_NUT_REGEX.test(combinedText)) {
                return { product, score: 0 };
            }
            if (constraints.excludeSugar && /\b(?:sugar|glazed|glaze)\b/i.test(combinedText)) {
                return { product, score: 0 };
            }
            if (constraints.strictDietary.some((re) => !re.test(combinedText))) {
                return { product, score: 0 };
            }

            const availPrices = getAvailablePrices(product);
            if (constraints.maxPrice !== null && !availPrices.some((p) => p <= constraints.maxPrice)) {
                return { product, score: 0 };
            }
            if (constraints.minPrice !== null && !availPrices.some((p) => p >= constraints.minPrice)) {
                return { product, score: 0 };
            }

            let score = (hasPriceConstraint && keywords.length === 0 && hintTerms.size === 0) ? 2 : 0;

            if (phraseRegex.test(name)) score += 20;
            if (phraseRegex.test(category)) score += 15;
            if (phraseRegex.test(description)) score += 10;

            const nameWords = name.match(/[a-z0-9]+/g) || [];
            const descWords = description.match(/[a-z0-9]+/g) || [];

            for (const kw of keywords) {
                const variants = expandKeywordVariants(kw);
                if (variants.some((v) => name.includes(v))) score += 6;
                else if (matchesFuzzyWord(kw, nameWords)) score += 4;

                if (variants.some((v) => category.includes(v))) score += 4;

                if (variants.some((v) => description.includes(v))) score += 3;
                else if (matchesFuzzyWord(kw, descWords)) score += 2;
            }

            for (const hint of hintTerms) {
                if (hint === 'special' && product.isSpecial) {
                    score += 2;
                    continue;
                }
                if (name.includes(hint) || category.includes(hint)) score += 2;
                else if (description.includes(hint)) score += 1;
            }

            if (constraints.wantsPiece && product.sellAsPiece) score += 4;
            if (constraints.wantsWhole && product.sellAsWhole) score += 4;
            if (score > 0 && isProductInStock(product)) score += 1;

            return { product, score };
        })
        .filter((entry) => entry.score > 0);

    scored.sort((a, b) => b.score - a.score || (b.product.isSpecial ? 1 : 0) - (a.product.isSpecial ? 1 : 0));
    return scored.map((entry) => entry.product);
}

const AI_TOTAL_BUDGET_MS = 8200;
const AI_ATTEMPT_TIMEOUT_MS = 5500;
const AI_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const AI_CACHE_MAX_ENTRIES = 120;
const aiSearchCache = new Map();

const AI_SYSTEM_INSTRUCTION = `You are a smart semantic product-search engine for CloudBake bakery (prices in NPR / Rs).
You will receive a JSON catalog of bakery products and a customer's query.
Return a JSON object with a single key "matches": an array ordered from most to least relevant:
{ "matches": [ { "id": "<_id>", "reason": "<2-5 word match reason>" } ] }
Rules:
- Output ONLY raw JSON matching that schema. No markdown, no extra text.
- Only include _id values present in CATALOG.
- Honor price limits (check price, piecePrice, and wholePrice; e.g. "under 200" includes items where an available option is <= 200).
- Honor portion intent ("slice"/"piece" -> piecePrice items; "whole cake" or weight queries like "1000g"/"1kg" -> wholePrice / wholeWeightGrams items).
- Respect dietary/allergen constraints strictly (e.g. for "nut-free", exclude walnut/almond/pistachio items; for "vegan" or "sugar-free", only match if explicitly supported, else return {"matches": []}).
- Tolerate typos and phonetic misspellings (e.g. "choclate", "crosant", "macaroon").
- Prefer inStock: true items over out-of-stock items.
- Keep each "reason" concise (2-5 words, e.g. "Assorted gift box", "Rich dark chocolate", "Under Rs 200").
- If no products are relevant, return {"matches": []}.`;

const AI_MODEL_ATTEMPTS = [
    {
        model: 'gemini-2.5-flash',
        generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
            thinkingConfig: { thinkingBudget: 0 },
        },
    },
    {
        model: 'gemini-3.5-flash-lite',
        generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
        },
    },
    {
        model: 'gemini-2.5-flash',
        generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
            thinkingConfig: { thinkingBudget: 0 },
        },
    },
];

function buildAiCatalogEntry(product) {
    const entry = {
        _id: product._id.toString(),
        name: product.name,
        category: product.category,
        description: product.description,
        price: product.price,
        inStock: isProductInStock(product),
    };
    if (product.sellAsPiece) entry.piecePrice = product.piecePrice;
    if (product.sellAsWhole) {
        entry.wholePrice = product.wholePrice;
        if (Number(product.wholeWeight) > 0) entry.wholeWeightGrams = Number(product.wholeWeight);
    }
    if (product.isSpecial) entry.special = true;
    if ((product.numReviews || 0) > 0) {
        entry.rating = product.rating;
        entry.reviews = product.numReviews;
    }
    return entry;
}

function getCatalogSignature(catalog) {
    return catalog
        .map((p) => `${p._id}:${p.price}:${p.piecePrice || ''}:${p.wholePrice || ''}:${p.wholeWeightGrams || ''}:${p.inStock ? 1 : 0}`)
        .join('|');
}

function getCachedAiMatches(cacheKey) {
    const entry = aiSearchCache.get(cacheKey);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        aiSearchCache.delete(cacheKey);
        return null;
    }
    // Refresh insertion order for LRU eviction
    aiSearchCache.delete(cacheKey);
    aiSearchCache.set(cacheKey, entry);
    return entry.matches;
}

function setCachedAiMatches(cacheKey, matches) {
    if (aiSearchCache.size >= AI_CACHE_MAX_ENTRIES) {
        const oldestKey = aiSearchCache.keys().next().value;
        aiSearchCache.delete(oldestKey);
    }
    aiSearchCache.set(cacheKey, {
        matches,
        expiresAt: Date.now() + AI_CACHE_TTL_MS,
    });
}

function parseGeminiMatches(text, validIds) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    } catch {
        // Strip markdown code fences if present
        const objMatch = text.match(/\{[\s\S]*\}/);
        const arrMatch = text.match(/\[[\s\S]*\]/);
        const raw = objMatch ? objMatch[0] : (arrMatch ? arrMatch[0] : null);
        if (!raw) throw new Error('Gemini returned unparseable response');
        parsed = JSON.parse(raw);
    }

    const items = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed?.matches) ? parsed.matches : null);

    if (!items) throw new Error('Gemini response did not contain a matches array');

    const seen = new Set();
    const matches = [];
    for (const item of items) {
        const id = typeof item === 'string' ? item : item?.id;
        if (typeof id === 'string' && validIds.has(id) && !seen.has(id)) {
            seen.add(id);
            const reason = typeof item === 'object' && item?.reason
                ? String(item.reason).trim().slice(0, 60)
                : '';
            matches.push({ id, reason });
        }
    }
    return matches;
}

function isRetryableAiError(error) {
    const status = Number(error?.status);
    if (status === 400 || status === 401 || status === 403) return false;
    const msg = String(error?.message || '');
    if (/API[_ ]key/i.test(msg)) return false;
    return true;
}

async function runSingleGeminiAttempt(genAI, attemptCfg, prompt, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const model = genAI.getGenerativeModel(
            {
                model: attemptCfg.model,
                generationConfig: attemptCfg.generationConfig,
                systemInstruction: AI_SYSTEM_INSTRUCTION,
            },
            { signal: controller.signal }
        );
        const result = await model.generateContent(prompt);
        return result.response.text().trim();
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Calls the Gemini API with a structured JSON schema, retrying transient
 * 503/timeout failures across fallback models within AI_TOTAL_BUDGET_MS.
 */
async function queryGeminiMatches(userQuery, catalog) {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'your_key_here') {
        throw new Error('GEMINI_API_KEY not configured - falling back to regex search.');
    }

    const normalizedKey = `${getCatalogSignature(catalog)}::${userQuery.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    const cached = getCachedAiMatches(normalizedKey);
    if (cached) {
        return { matches: cached, cacheHit: true };
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const prompt = `CATALOG:\n${JSON.stringify(catalog)}\n\nUSER QUERY: "${userQuery}"\n\nReturn the JSON matches object now:`;
    const validIds = new Set(catalog.map((p) => p._id));
    const deadline = Date.now() + AI_TOTAL_BUDGET_MS;

    let lastError;
    for (let i = 0; i < AI_MODEL_ATTEMPTS.length; i++) {
        const attemptCfg = AI_MODEL_ATTEMPTS[i];
        const remainingMs = deadline - Date.now();
        if (remainingMs < 1200) break;

        const timeoutMs = Math.min(AI_ATTEMPT_TIMEOUT_MS, remainingMs);
        try {
            const text = await runSingleGeminiAttempt(genAI, attemptCfg, prompt, timeoutMs);
            const matches = parseGeminiMatches(text, validIds);
            setCachedAiMatches(normalizedKey, matches);
            return { matches, cacheHit: false };
        } catch (error) {
            lastError = error;
            if (!isRetryableAiError(error)) {
                throw error;
            }
            console.warn(`Gemini search attempt (${attemptCfg.model}) failed: ${error.message}`);
            if (i < AI_MODEL_ATTEMPTS.length - 1 && deadline - Date.now() > 1600) {
                await new Promise((r) => setTimeout(r, 150));
            }
        }
    }

    throw lastError || new Error('Gemini API request failed');
}

const searchProducts = async (req, res) => {
    try {
        await connectDB();
    } catch (error) {
        console.error('searchProducts - DB connection error:', error);
        return res.status(503).json({ message: 'Service Unavailable: Database connection failed' });
    }

    const query = (req.query.q || '').trim();

    let allProducts;
    try {
        allProducts = await Product.find({ isAvailable: { $ne: false } }).lean();
    } catch (err) {
        console.error('searchProducts DB fetch error:', err);
        return res.status(500).json({ message: 'Server Error' });
    }

    if (!query) {
        return res.json({ products: allProducts, mode: 'all' });
    }

    if (allProducts.length === 0) {
        return res.json({ products: [], mode: 'ai' });
    }

    let mode = 'ai';
    let resultProducts = [];

    try {
        const catalog = allProducts.map(buildAiCatalogEntry);
        const { matches } = await queryGeminiMatches(query, catalog);

        if (matches.length === 0) {
            res.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
            return res.json({ products: [], mode: 'ai' });
        }

        const productMap = new Map(allProducts.map((p) => [p._id.toString(), p]));
        resultProducts = matches
            .map(({ id, reason }) => {
                const product = productMap.get(id);
                if (!product) return null;
                return reason ? { ...product, aiReason: reason } : product;
            })
            .filter(Boolean);

        res.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    } catch (aiError) {
        console.warn(`AI search failed ("${query}"), using regex fallback. Reason: ${aiError.message}`);
        mode = 'fallback';
        res.set('Cache-Control', 'no-store');
        try {
            resultProducts = await regexFallback(query, allProducts);
        } catch (fallbackError) {
            console.error('searchProducts fallback error:', fallbackError);
            return res.status(500).json({ message: 'Server Error' });
        }
    }

    return res.json({ products: resultProducts, mode });
};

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
                // Stage 1: Cold-start fallback to global best-sellers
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
                // Stage 2: Personalized score from past orders and reviews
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

        // Verify customer has a non-cancelled order containing this item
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

        // Upsert review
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

        // Recalculate average rating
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

module.exports = {
    getAllProducts,
    searchProducts,
    getPersonalizedRecommendations,
    getRecentReviews,
    getProductReviews,
    checkCanReview,
    addOrUpdateReview
};
