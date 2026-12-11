# CloudBake — Algorithms & Technical Reference Documentation

This document provides a detailed breakdown of every core algorithm, scoring heuristic, pricing engine, validation gate, and caching/security mechanism implemented in the CloudBake full-stack bakery platform.

All symbols, weights, thresholds, API endpoints, and formulas documented here correspond directly to the current implementation in `backend/`.

## Associated UML Diagrams (draw.io)

Each major algorithm family has a standalone UML diagram in [`diagrams/`](../diagrams/) ready to open in [draw.io / diagrams.net](https://app.diagrams.net/):

| Diagram File | UML Type | Algorithms Covered |
| :--- | :--- | :--- |
| [algo-recommendation-activity.drawio](../diagrams/algo-recommendation-activity.drawio) | Activity Diagram | Two-Stage Progressive Recommendation Engine, Co-Purchase Signals, Diversity Cap & Backfill |
| [algo-ai-search-activity.drawio](../diagrams/algo-ai-search-activity.drawio) | Activity Diagram | Client Debounced Search, Gemini 2.5 Flash Timeout Race & Regex Fallback |
| [algo-checkout-khalti-activity.drawio](../diagrams/algo-checkout-khalti-activity.drawio) | Activity Diagram | Variant Stock Control, Promo Validation, Checkout Pricing & Khalti KPG-2 Verification |
| [algo-reviews-loyalty-activity.drawio](../diagrams/algo-reviews-loyalty-activity.drawio) | Activity Diagram | Verified-Purchase Review Gating, Rating Aggregation & Loyalty Tier Classification |
| [algo-custom-cake-activity.drawio](../diagrams/algo-custom-cake-activity.drawio) | Activity Diagram | Unified 5-Step Custom Cake Validation, Tax/Total Calculation & Multipart Persistence |
| [algo-system-uml-sequence.drawio](../diagrams/algo-system-uml-sequence.drawio) | Sequence Diagram | Cross-Component Algorithmic Interactions (Browser, Express, MongoDB, Gemini, Khalti) |

---

## 1. Two-Stage Progressive Recommendation Algorithm

**Primary Implementation:** `getPersonalizedRecommendations`, `computeGlobalOrderSignals`, `matchOrderItemToProduct`, `isProductInStock`, `getDefaultVariantAndPrice` in [`backend/controllers/productController.js`](../backend/controllers/productController.js)  
**Endpoint:** `GET /api/products/recommendations/personalized?limit=6&excludeIds=...&cartIds=...` (Optional JWT `Bearer` authentication)

### 1.1 Purpose
Solve both the **cold-start problem** for anonymous / first-time visitors and **progressive personalization** for repeat customers without requiring pre-trained offline ML models.

### 1.2 Step-by-Step Execution
1. **Optional Identity Resolution**: Checks `Authorization: Bearer <token>`. If valid, fetches the authenticated `User`; otherwise proceeds cleanly with `user = null`.
2. **Parameter Normalization**: Clamps `limit` to `[1, 12]` (default `6`), parses comma-separated `excludeIds` and `cartIds`.
3. **Global Order Signals (`computeGlobalOrderSignals`)**:
   - Scans all non-cancelled `Order` records (`status: { $ne: 'Cancelled' }`).
   - Resolves each line item to a catalog `Product` by ObjectId first, falling back to `cleanProductName(item.name)` (strips trailing `(piece)` / `(whole)` suffixes).
   - Accumulates `salesStats[pid] = { unitsSold, orderCount }`.
   - Builds an unweighted symmetric **co-occurrence graph** `coOccurrence[a][b]`: whenever two distinct products appear in the same order, `coOccurrence[a][b]` increments by `1`.
4. **Live Cart Context Extraction**:
   - For each `cartIds` item, collects `cartCategories` and sums peer co-occurrence counts into `cartCoPurchaseScores[peerId]`.
5. **Global Best-Seller Base Score (`bestSellerScore`)**:
   Computed for every in-stock candidate product (`isProductInStock(p)` and not in `excludeIds`). Unreviewed items (`numReviews === 0`) contribute `effectiveRating = 0` so zero-review items never receive artificial rating inflation:
   $$\text{bestSellerScore}(p) = 25 \cdot \text{unitsSold} + 15 \cdot \text{orderCount} + 4 \cdot \text{effectiveRating} + 2 \cdot \min(\text{numReviews}, 10) + 6 \cdot \mathbb{I}[\text{isSpecial}]$$
6. **Live Cart Pairing Boost (`cartPairingBoost`)**:
   When `cartCategories` is non-empty:
   - `+12` if `p.category` matches a category in the cart.
   - `+15` for each cart category `cCat` where `p.category` is listed in `COMPLEMENTARY_MAP[cCat]` (`Cakes -> [Pastries, Donuts]`, `Pastries -> [Cakes, Breads]`, `Donuts -> [Pastries, Cakes]`, `Breads -> [Pastries, Seasonal]`, `Seasonal -> [Cakes, Pastries]`).
   - `+10 * cartCoPurchaseScores[pid]`.
7. **Stage Decision**:
   - **Stage 1 (`orderCount === 0`, First-Time / Guest User — `mode: "bestsellers"`)**:
     $$\text{score}(p) = \text{bestSellerScore}(p) + \text{cartPairingBoost}(p)$$
     Tags assigned in priority order: `'Best Seller'` (`unitsSold > 0`), `'Pairs Well'` (`cartPairingBoost > 0`), `'Top Rated'` (`numReviews > 0 && rating >= 4.5`), `'Chef Special'` (`isSpecial`), or `'Popular'`.
   - **Stage 2 (`orderCount >= 1`, Returning Customer — `mode: "personalized"`)**:
     - Sorts customer's non-cancelled orders newest-first (`orderIdx = 0, 1, 2, ...`).
     - Applies exponential **recency decay**:
       $$\text{recencyDecay}(\text{orderIdx}) = 0.85^{\text{orderIdx}}$$
     - Accumulates per-product history `{ timesOrdered, totalUnits, recencyScore += qty * recencyDecay }`, category affinity `categoryScores[cat] += qty * 25 * recencyDecay`, and recency-weighted co-purchases `userCoPurchaseScores[peerId] += cnt * recencyDecay`.
     - Incorporates user reviews: for `rating >= 4`, adds `rating * 4` to the product's `categoryScores`.
     - Computes progressive **repeat-customer multiplier**:
       $$\text{repeatStrength} = \min\big(2.5,\; 1 + (\text{orderCount} - 1) \cdot 0.35\big)$$
     - Computes `personalScore`:
       $$\text{personalScore}(p) = \text{repeatStrength} \cdot \Big[\mathbb{I}[\text{hist}](45 \cdot \text{timesOrdered} + 30 \cdot \text{recencyScore}) + \min(\text{catAffinity}, 120) + 28 \cdot \mathbb{I}[\text{p.cat} \in \text{COMPLEMENTARY\_MAP}[\text{topCategory}]] + 22 \cdot \text{coScore}\Big] + \text{reviewAdj}(p)$$
       where `reviewAdj(p)` is `+8 * userRating` if `userRating >= 4`, `-60` if `userRating <= 2`, or `0` otherwise.
     - Blends shrinking global weight with growing personalization:
       $$\text{score}(p) = 0.25 \cdot \text{bestSellerScore}(p) + \text{personalScore}(p) + \text{cartPairingBoost}(p)$$
8. **Category Diversity Filtering & Backfill**:
   - Sorts candidates descending by `score`.
   - Caps products per category at $\text{maxPerCategory} = \max(2, \lceil \text{limit} / 2 \rceil)$, allowing exceptions only while `finalRecommendations.length < Math.min(4, limit)`.
   - If fewer than `limit` items were accepted, performs a second pass over `scoredProducts` to backfill unselected items up to `limit`.

### 1.3 Complexity
Let $P$ be active products, $O$ total orders, and $I$ total order line items across all orders:
- **Time Complexity:** $O(O \cdot k^2 + P \log P)$ where $k$ is distinct products per order ($k$ typically small) for co-occurrence accumulation and candidate sorting.
- **Space Complexity:** $O(P^2)$ worst-case for the sparse co-occurrence map, $O(P)$ for product statistics and candidates.

---

## 2. AI Semantic Search with Timeout Race & Regex Fallback

**Primary Implementation:**
- Backend: `searchProducts`, `queryGeminiForIds`, `regexFallback` in [`backend/controllers/productController.js`](../backend/controllers/productController.js) (`GET /api/products/search?q=...`)
- Frontend: `debouncedAISearch`, `performAISearch`, `filterAndSearchItems` in [`backend/public/js/menu.js`](../backend/public/js/menu.js)

### 2.1 Client-Side Dispatch & Debounce
1. `searchInput` triggers on `input`. Empty input immediately restores `allProducts`.
2. Non-empty input runs inside `debounce(..., 600)` (600 ms idle wait).
3. Queries shorter than 2 characters (`query.length < 2`) run client-side substring filtering (`filterAndSearchItems`) on `allProducts` (`category`, `name`, `description`) with zero network calls.
4. Queries `>= 2` characters invoke `GET /api/products/search?q=...`.

### 2.2 Backend AI Search & Resilience Pipeline
1. Trims `q`. If empty, returns all available products (`mode: 'all'`).
2. Fetches lightweight catalog projection `{ _id, name, category, description }` for all available products (`isAvailable !== false`).
3. **`queryGeminiForIds(userQuery, catalog)`**:
   - Checks `process.env.GEMINI_API_KEY`. Missing or placeholder keys immediately throw to trigger fallback.
   - Calls `gemini-2.5-flash` with `temperature: 0.1` and `responseMimeType: 'application/json'`, instructing the model to return a relevance-ordered JSON array of `_id` strings.
   - Races the Gemini promise against an explicit timeout (`AI_TIMEOUT_MS = 7000` ms) using `Promise.race([aiPromise, timeoutPromise])`.
   - Parses JSON response (stripping accidental markdown wrappers via `/\[[\s\S]*\]/` regex if direct `JSON.parse` fails) and filters strictly to `typeof id === 'string'`.
4. **Order-Preserving Reconstruction (`mode: 'ai'`)**:
   - Fetches matching MongoDB documents with `{ _id: { $in: rankedIds } }`.
   - Indexes into a `Map` by `_id` string and maps over `rankedIds` so AI relevance ranking is preserved (MongoDB `$in` does not guarantee input array order).
5. **Automatic Regex Fallback (`mode: 'fallback'`)**:
   - Any failure (missing key, 7s timeout, malformed output, API error) logs a warning and invokes `regexFallback(query)`.
   - Escapes regex metacharacters (`/[.*+?^${}()|[\]\\]/g`) to prevent ReDoS/invalid-regex errors and runs a case-insensitive MongoDB `$or` query over `name`, `description`, and `category`.

### 2.3 Complexity
- **AI Path Time:** Network-bound, strictly bounded by `AI_TIMEOUT_MS = 7000` ms + $O(R)$ map reconstruction ($R = |\text{rankedIds}|$).
- **Fallback Path Time:** $O(P)$ collection scan on available products.

---

## 3. Verified-Purchase Review Gate & Rating Aggregation

**Primary Implementation:**
- Backend: `checkCanReview`, `addOrUpdateReview`, `getProductReviews`, `getRecentReviews` in [`backend/controllers/productController.js`](../backend/controllers/productController.js); `GET /api/stats/homepage` in [`backend/routes/statsRoutes.js`](../backend/routes/statsRoutes.js)
- Models: [`backend/models/Review.js`](../backend/models/Review.js) (compound unique index `{ product: 1, user: 1 }`), [`backend/models/product.js`](../backend/models/product.js) (`rating` default `0`, `numReviews` default `0`)

### 3.1 Verified-Purchase Eligibility Algorithm (`checkCanReview` / `addOrUpdateReview`)
1. Validates input rating: $1 \le \text{Number(rating)} \le 5$.
2. Queries `Order` for an order belonging to `req.user._id` with `status` in `['Processing', 'Confirmed', 'Out for Delivery', 'Delivered']` (excluding `Cancelled`) where any element of `orderItems` matches either:
   - `orderItems.product === productId`, **or**
   - `orderItems.name` starts with escaped `product.name` (case-insensitive regex, accommodating variant labels like `(Piece)`/`(Whole)`).
3. If no matching purchase exists, rejects with HTTP `403` (`"Verified buyers only..."`).

### 3.2 Rating Upsert & Atomic Re-Aggregation
1. Queries existing `Review` for `(productId, userId)`. Updates in place if found (`200`), or creates new (`201`).
2. Fetches all `Review` documents for `productId` (`allReviews`):
   $$\text{numReviews} = |\text{allReviews}|, \qquad \text{avgRating} = \text{round}_1\!\left(\frac{\sum_{r \in \text{allReviews}} r.\text{rating}}{\text{numReviews}}\right)$$
3. Persists `product.rating = avgRating` and `product.numReviews = numReviews`.
4. **Zero-Rating Guarantee & Homepage Stats**:
   - `Product.rating` schema defaults to `0`, and `getProductReviews` returns `reviews.length > 0 ? product.rating : 0`.
   - `menu.js` and `script.js` render hollow gray stars + `"No ratings yet"` whenever `numReviews === 0`.
   - `GET /api/stats/homepage` computes store-wide `averageRating` strictly from the `Review` collection (`0` if `reviews.length === 0`).

---

## 4. Variant-Aware Stock Validation, Checkout Pricing, Promo & Khalti State Machine

**Primary Implementation:**
- Cart & Checkout: [`backend/public/js/checkout.js`](../backend/public/js/checkout.js), [`backend/routes/orderRoutes.js`](../backend/routes/orderRoutes.js)
- Promos: [`backend/routes/promoRoutes.js`](../backend/routes/promoRoutes.js)
- Payment Gateway: [`backend/routes/khaltiRoutes.js`](../backend/routes/khaltiRoutes.js)

### 4.1 Variant-Based Stock Resolution & Mutation (`orderRoutes.js`)
Each product supports piece/whole variants (`sellAsPiece`, `sellAsWhole`, `pieceStock`, `wholeStock`) or legacy single-unit stock (`stock`):
```text
resolveStockField(variant):
  if variant == "piece" -> "pieceStock"
  else if variant == "whole" -> "wholeStock"
  else -> "stock"
```
- **Order Placement (`POST /api/orders`)**: Validates `product[stockField] >= item.qty` for every line item before saving the `Order` (`status: 'Processing'`), then atomically decrements via `$inc: { [stockField]: -item.qty }`.
- **Customer Cancellation (`PUT /api/orders/:id/cancel`)**: Verifies ownership (`order.user === req.user._id` or `admin`), permits cancellation **only** when `order.status === 'Processing'`, sets `status = 'Cancelled'`, and restores inventory via `$inc: { [stockField]: +item.qty }`.

### 4.2 Promo Code Validation (`GET /api/promos/validate/:code?cartTotal=...`)
Sequentially evaluates:
1. Normalize code: `code.toUpperCase().trim()`.
2. Exists in `Promo` collection?
3. `promo.isActive === true`?
4. `new Date() <= new Date(promo.expirationDate)`?
5. `cartTotal >= promo.minimumSpend`?

Only if all 5 checks pass is `valid: true` and `discountPercentage` returned.

### 4.3 Checkout Pricing Equation (`CheckoutManager.calculateTotals`)
$$\begin{aligned}
\text{subtotal} &= \sum_{i \in \text{cart}} \big(\text{parsePrice}(i.\text{price}) \times i.\text{quantity}\big) \\
\text{deliveryFee} &= 100\text{ NPR} \\
\text{tax} &= 0.13 \times \text{subtotal} \\
\text{gross} &= \text{subtotal} + \text{deliveryFee} + \text{tax} \\
\text{discountAmount} &= \begin{cases} \text{round}\!\big(\text{gross} \times \frac{\text{promoDiscount}}{100}\big) & \text{if } \text{promoDiscount} > 0 \\ 0 & \text{otherwise} \end{cases} \\
\text{finalTotal} &= \text{round}(\text{gross} - \text{discountAmount})
\end{aligned}$$

### 4.4 Khalti KPG-2 Verification State Machine (`khaltiRoutes.js`)
1. **Initiation (`POST /api/khalti/initiate`)**: Converts NPR to paisa ($\text{amountInPaisa} = \text{round}(\text{amount} \times 100)$), rejects `< 1000` paisa (Rs 10 minimum), posts payload to `${KHALTI_GATEWAY_URL}/epayment/initiate/`, stores `order.khaltiPidx`, and returns `payment_url`.
2. **Server-Side Lookup Verification (`POST /api/khalti/verify`)**: Never trusts URL query params alone; posts `{ pidx }` to `${KHALTI_GATEWAY_URL}/epayment/lookup/` and transitions based on gateway `lookupData.status`:
   - **`Completed`**: Sets `isPaid = true`, `paidAt`, `khaltiTransactionId`, `status = 'Confirmed'`.
   - **`Pending`**: Keeps order unchanged, returns `success: false, status: 'Pending'`.
   - **`User canceled` / `Expired`**: If `order.status === 'Processing'`, transitions to `status = 'Cancelled'` and restores `pieceStock`/`wholeStock`/`stock` for all order items via `$inc`.

---

## 5. Loyalty Points & Progressive Tier Classification

**Primary Implementation:** [`backend/utils/loyalty.js`](../backend/utils/loyalty.js), [`backend/routes/authRoutes.js`](../backend/routes/authRoutes.js), [`backend/routes/orderRoutes.js`](../backend/routes/orderRoutes.js), [`backend/controllers/adminController.js`](../backend/controllers/adminController.js)

### 5.1 Points Accrual Rules
- **Account Registration**: Starts with `+10` welcome points.
- **Order Placement & Delivery**: Awards $\lfloor \text{totalPrice} / 10 \rfloor$ points (1 point per NPR 10 spent).
- Also self-heals mismatched tiers automatically during login (`POST /api/auth/login`) and profile fetch (`GET /api/auth/profile`) via `getTierFromPoints(user.points)`.

### 5.2 Tier Threshold Function
| Points Range | Tier | Next Tier (`pointsToNextTier`) |
| :--- | :--- | :--- |
| $0 \le \text{points} < 500$ | **Bronze** | Silver (`500 - points` needed) |
| $500 \le \text{points} < 1500$ | **Silver** | Gold (`1500 - points` needed) |
| $1500 \le \text{points} < 3000$ | **Gold** | Platinum (`3000 - points` needed) |
| $\text{points} \ge 3000$ | **Platinum** | `null` (Top Tier) |

---

## 6. Unified 5-Step Custom Cake Builder & Pricing Engine

**Primary Implementation:** [`backend/public/js/custom-maker.js`](../backend/public/js/custom-maker.js), [`backend/public/custom-maker.html`](../backend/public/custom-maker.html), [`backend/models/CustomOrder.js`](../backend/models/CustomOrder.js), `POST /api/orders/custom` in [`backend/routes/orderRoutes.js`](../backend/routes/orderRoutes.js)

### 6.1 Step Progression & Validation State Machine
- **Step 1 — Base, Size & Tiers**: Single-select Cake Base required (`Vanilla Cloud Sponge` Rs 500 to `Champagne & Rose Sponge` Rs 1800), Diameter Size (`6"` `+0`, `8"` `+500` default, `10"` `+1000`, `12"` `+1500`), Tiers (`1` `+0` default, `2` `+3000`, `3` `+6000`, `4` `+10000`).
- **Step 2 — Fillings & Layers**: Multi-select Fillings (`1 <= fillings.length <= 2` required) + Layers (`2` `+0` default, `3` `+800`, `4` `+1500`).
- **Step 3 — Icing & Finish**: Single-select Icing required (`Cloud Buttercream` Rs 799 up to `Metallic Sheen Fondant` Rs 1799).
- **Step 4 — Decorations & Extras**: Optional unlimited multi-select across Toppings & Event Decorations (`+Rs 499` to `+Rs 2000`).
- **Step 5 — Event Details, Requests & Inspiration**: All optional (`occasion`, `eventDate` with `min = today`, `guestCount`, `colorTheme`, `venueType`, `specialRequest`, and inspiration photo `image <= 5 MB` image MIME check).

### 6.2 Dynamic Quote & Payload Formula
$$\begin{aligned}
\text{baseParts} &= \text{base.price} + \sum_{f \in \text{fillings}} f.\text{price} + \text{icing.price} \\
\text{upgradesTotal} &= \text{size.price} + \text{layers.price} + \text{tiers.price} + \sum_{x \in \text{extras}} x.\text{price} \\
\text{subtotal} &= \text{baseParts} + \text{upgradesTotal} \\
\text{tax} &= 0.08 \times \text{subtotal} \\
\text{finalPrice} &= \text{round}(\text{subtotal} + \text{tax})
\end{aligned}$$

Submitted via `multipart/form-data` (`upload.single('referenceImage')` -> Cloudinary storage via `multer-storage-cloudinary` with 5 MB limit) as `orderMode: 'unified'`. Also includes legacy draft key migration inside `loadDraft()`.

---

## 7. Security, Serverless Connection Caching, Rate Limiting & Admin Analytics

### 7.1 Authentication & Cryptography
- **Password Hashing** ([`backend/models/user.js`](../backend/models/user.js)): Mongoose pre-save hook short-circuits if `!this.isModified('password')`; otherwise generates random 10-round salt (`bcrypt.genSalt(10)`) and stores `bcrypt.hash`. Login compares hashes via `bcrypt.compare`.
- **JWT Lifecycle** ([`backend/routes/authRoutes.js`](../backend/routes/authRoutes.js), [`backend/middleware/authMiddleware.js`](../backend/middleware/authMiddleware.js)): Signs `{ id }` (`1d` standard expiry, `30d` if `rememberMe`), and `protect` extracts `Bearer` token, verifies signature, and attaches `User` (excluding `password`) to `req.user`.

### 7.2 Idempotent Serverless DB Connection Caching ([`backend/config/db.js`](../backend/config/db.js))
Prevents cold-start race conditions on Vercel Lambdas:
1. If `mongoose.connection.readyState === 1`, returns synchronously.
2. If an in-flight `connectionPromise` exists, returns the shared Promise so concurrent requests coalesce onto one connection attempt (`bufferCommands: false` disables silent 10 s queueing).
3. On connection failure, clears `connectionPromise = null` so subsequent invocations retry cleanly.

### 7.3 Rate Limiting & Stale-While-Revalidate Caching
- **API Rate Limiting** ([`backend/server.js`](../backend/server.js)): `express-rate-limit` on `/api` with `15 * 60 * 1000` ms window, capped at `250` requests in production and `1000` in development, returning structured JSON errors (`standardHeaders: true`).
- **Two-Layer Menu Caching**:
  - CDN/Edge ([`backend/controllers/productController.js`](../backend/controllers/productController.js)): `Cache-Control: s-maxage=3600, stale-while-revalidate=86400`.
  - Browser ([`backend/public/js/menu.js`](../backend/public/js/menu.js)): Renders immediately from `localStorage['cloudbake_menu_v2']`, fetches `/api/products` in the background, and compares serialized JSON (`freshJSON !== cached`) to re-render only on actual mutations.

### 7.4 Admin Analytics Aggregation (`getAnalytics` in [`backend/controllers/adminController.js`](../backend/controllers/adminController.js))
- **Low-Stock Threshold (`< 5`)**: Checks all available products; flags an item as low stock if `sellAsPiece && pieceStock < 5`, `sellAsWhole && wholeStock < 5`, or legacy `!sellAsPiece && !sellAsWhole && stock < 5`.
- **Total Revenue**: Runs MongoDB aggregation pipeline: `[{ $match: { status: 'Delivered' } }, { $group: { _id: null, totalRevenue: { $sum: "$totalPrice" } } }]`.
