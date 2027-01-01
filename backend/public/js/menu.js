document.addEventListener('DOMContentLoaded', async () => {
    const filterBtns = document.querySelectorAll('.filter-btn');
    const searchInput = document.getElementById('menu-search');
    const searchClearIcon = document.getElementById('search-clear-icon');
    const suggestionChips = document.querySelectorAll('.ai-suggestion-chip');
    const grid = document.getElementById('menu-items-grid');
    const aiBadge = document.getElementById('ai-search-badge');

    function syncClearIcon() {
        if (!searchClearIcon || !searchInput) return;
        searchClearIcon.classList.toggle('visible', searchInput.value.trim().length > 0);
    }
    let allProducts = [];
    let aiSearchActive = false; // Track whether AI results are currently displayed
    let activeSearchController = null;
    let activeSearchSeq = 0;

    function escapeMenuHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Debounce helper with cancel support
    function debounce(fn, delay) {
        let timer;
        const debounced = (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
        debounced.cancel = () => clearTimeout(timer);
        return debounced;
    }

    // Toast helper (delegates to global if present)
    function showToast(message, type = 'info') {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.className = `toast toast-${type} show`;
        setTimeout(() => toast.classList.remove('show'), 4000);
    }

    // Reset category filter buttons to "All Items"
    function resetCategoryFilter() {
        filterBtns.forEach(b => b.classList.remove('active'));
        const allBtn = document.querySelector('.filter-btn[data-filter="all"]');
        if (allBtn) allBtn.classList.add('active');
    }

    // Loading skeleton for AI search state
    function showAILoadingState() {
        if (!grid) return;
        grid.innerHTML = `
            <div class="skeleton-card">
                <div class="skeleton-img"></div>
                <div class="skeleton-content">
                    <div class="skeleton-line long"></div>
                    <div class="skeleton-line short"></div>
                    <div class="skeleton-line medium"></div>
                </div>
            </div>
            <div class="skeleton-card">
                <div class="skeleton-img"></div>
                <div class="skeleton-content">
                    <div class="skeleton-line long"></div>
                    <div class="skeleton-line short"></div>
                    <div class="skeleton-line medium"></div>
                </div>
            </div>
            <div class="skeleton-card">
                <div class="skeleton-img"></div>
                <div class="skeleton-content">
                    <div class="skeleton-line long"></div>
                    <div class="skeleton-line short"></div>
                    <div class="skeleton-line medium"></div>
                </div>
            </div>
        `;
        if (aiBadge) {
            aiBadge.innerHTML = `
                <div class="ai-badge ai-badge--loading">
                    <span class="ai-badge__icon">✨</span>
                    <span class="ai-badge__text">AI is searching<span class="ai-dots"><span>.</span><span>.</span><span>.</span></span></span>
                </div>
            `;
            aiBadge.style.display = 'block';
        }
        // Add glowing ring to search bar
        if (searchInput) searchInput.closest('.search-bar').classList.add('ai-active');
    }

    // Clear AI UI state
    function clearAIState() {
        if (aiBadge) {
            aiBadge.innerHTML = '';
            aiBadge.style.display = 'none';
        }
        if (searchInput) searchInput.closest('.search-bar').classList.remove('ai-active');
    }

    // Fetch and render

    const MENU_CACHE_KEY = 'cloudbake_menu_v2';
    localStorage.removeItem('cloudbake_menu');

    function updateMenuItemCount(count) {
        const countEl = document.getElementById('menu-item-count');
        if (countEl) {
            countEl.textContent = `${count} Item${count === 1 ? '' : 's'} Available`;
        }
    }

    async function loadProducts() {
        // Serve cached data immediately if present
        const cached = localStorage.getItem(MENU_CACHE_KEY);
        if (cached) {
            try {
                allProducts = JSON.parse(cached);
                updateMenuItemCount(allProducts.length);
                renderProducts(allProducts);
                // Skip the loading placeholder — cached content is already visible
            } catch {
                // Corrupt cache — clear it and fall through to show the placeholder
                localStorage.removeItem(MENU_CACHE_KEY);
                if (grid) grid.innerHTML = '<p>Loading our delicious menu...</p>';
            }
        } else {
            // No cache yet — show a loading message while we fetch
            if (grid) grid.innerHTML = '<p>Loading our delicious menu...</p>';
        }

        // Fetch fresh data in the background
        try {
            const res = await fetch('/api/products');
            const freshProducts = await res.json();

            updateMenuItemCount(freshProducts.length);
            // Only re-render if the data has actually changed (avoids DOM thrashing)
            const freshJSON = JSON.stringify(freshProducts);
            if (freshJSON !== cached) {
                allProducts = freshProducts;
                localStorage.setItem(MENU_CACHE_KEY, freshJSON);
                if (!aiSearchActive && !(searchInput && searchInput.value.trim())) {
                    renderProducts(allProducts);
                }
            }
        } catch (error) {
            console.error('Failed to load menu:', error);
            // If we already rendered from cache, stay silent — user already sees content.
            // Only show the error state if there was nothing to display at all.
            if (!cached) {
                if (grid) grid.innerHTML = '<p>Sorry, we could not load the menu at this time. Please try again later.</p>';
            }
        }
    }

    function renderProducts(products) {
        if (!grid) return;
        grid.innerHTML = '';

        if (products.length === 0) {
            const hasActiveQuery = Boolean(searchInput && searchInput.value.trim());
            grid.innerHTML = `
                <div class="no-results">
                    <i class="fas fa-search"></i>
                    <p>No items found matching your criteria.</p>
                    ${hasActiveQuery ? '<button type="button" class="no-results__reset" id="no-results-reset-btn">Browse all items</button>' : ''}
                </div>`;
            document.getElementById('no-results-reset-btn')?.addEventListener('click', clearSearch);
            return;
        }

        products.forEach(item => {
            const hasPiece = item.sellAsPiece && item.pieceStock > 0;
            const hasWhole = item.sellAsWhole && item.wholeStock > 0;
            const hasOptions = hasPiece || hasWhole;
            const wholeWeight = Number(item.wholeWeight) > 0 ? Number(item.wholeWeight) : 0;
            const wholeWeightLabel = wholeWeight > 0 ? ` (${wholeWeight}g)` : '';

            // Determine default variant, price, and stock
            let defaultVariant, defaultPrice, defaultStock;
            if (hasPiece && hasWhole) {
                defaultVariant = 'piece';
                defaultPrice   = item.piecePrice;
                defaultStock   = item.pieceStock;
            } else if (hasPiece) {
                defaultVariant = 'piece';
                defaultPrice   = item.piecePrice;
                defaultStock   = item.pieceStock;
            } else if (hasWhole) {
                defaultVariant = 'whole';
                defaultPrice   = item.wholePrice;
                defaultStock   = item.wholeStock;
            } else {
                // Legacy product — use flat price/stock
                defaultVariant = '';
                defaultPrice   = item.price;
                defaultStock   = item.stock;
            }

            const isOutOfStock = defaultStock === 0 && !hasOptions;
            const cardOpacity  = isOutOfStock ? '0.6' : '1';

            // Stock badge (for single-price items only)
            const stockBadge = (!hasOptions && item.stock > 0)
                ? `<span class="stock-badge" style="background:#f1c40f;color:#333;padding:3px 10px;border-radius:12px;font-size:12px;display:inline-block;">Only ${item.stock} left!</span>`
                : (!hasOptions && item.stock === 0)
                    ? `<span class="stock-badge out-of-stock" style="background:#e74c3c;color:white;padding:3px 10px;border-radius:12px;font-size:12px;display:inline-block;">Sold Out</span>`
                    : '';

            // Build quantity options
            const buildQtyOptions = (max) => {
                if (!max || max <= 0) return '<option value="0" disabled>Out of stock</option>';
                return Array.from({ length: Math.min(max, 20) }, (_, i) =>
                    `<option value="${i + 1}">${i + 1}</option>`
                ).join('');
            };

            // Variant selector (shown when both options are active)
            const variantSelectHtml = (hasPiece && hasWhole) ? `
                <select class="variant-select" data-id="${item._id}"
                        data-piece-price="${item.piecePrice}" data-piece-stock="${item.pieceStock}"
                        data-whole-price="${item.wholePrice}" data-whole-stock="${item.wholeStock}"
                        data-whole-weight="${wholeWeight}"
                        style="width:100%;height:36px;padding:6px 8px;border:1px solid #ddd;border-radius:8px;font-size:13px;cursor:pointer;">
                    <option value="piece">🍰 Piece — Rs ${item.piecePrice}</option>
                    <option value="whole">🎂 Whole Cake${wholeWeightLabel} — Rs ${item.wholePrice}</option>
                </select>` : '';

            const wholeOptionBadgeHtml = (!hasPiece && hasWhole)
                ? `<span class="whole-option-badge">🎂 Whole Cake${wholeWeightLabel}</span>`
                : '';

            // Price display
            const priceHtml = (hasPiece && hasWhole)
                ? `<span class="price item-price-display" data-id="${item._id}">Rs ${item.piecePrice}</span>`
                : `<span class="price">Rs ${defaultPrice}</span>`;

            // Quantity selector
            const qtyHtml = hasOptions ? `
                <select class="qty-select" data-id="${item._id}"
                        style="width:64px;padding:6px 4px;border:1px solid #ddd;border-radius:8px;font-size:13px;cursor:pointer;">
                    ${buildQtyOptions(defaultStock)}
                </select>` : '';

            // Add button
            const btnDisabled = (isOutOfStock && !hasOptions) ? 'disabled style="background:#ccc;cursor:not-allowed;"' : '';
            const btnText     = (isOutOfStock && !hasOptions) ? '<i class="fas fa-times"></i> Sold Out' : '<i class="fas fa-plus"></i> Add';

            const reviewCount = item.numReviews || 0;
            const hasRatings  = reviewCount > 0;
            const starsHtml   = getStarIcons(hasRatings ? item.rating : 0);
            const ratingScore = hasRatings ? Number(item.rating).toFixed(1) : 'No ratings yet';

            const card = document.createElement('div');
            card.className = 'menu-item';
            card.setAttribute('data-category', item.category || 'cakes');
            card.setAttribute('data-id', item._id);
            card.style.opacity = cardOpacity;

            const imgSrc = (item.image && (item.image.startsWith('http') || item.image.startsWith('/') || item.image.startsWith('img/')))
                ? item.image
                : (item.image ? `/uploads/${item.image}` : 'img/donuts.jpg');

            card.innerHTML = `
                <div class="item-image">
                    <img src="${imgSrc}" alt="${item.name}" onerror="this.src='img/donuts.jpg'">
                    ${item.isSpecial ? '<div class="item-badge">Special</div>' : ''}
                </div>
                <div class="item-content">
                    <h3>${item.name}</h3>
                    ${item.aiReason ? `<div class="ai-match-reason">✨ ${escapeMenuHtml(item.aiReason)}</div>` : ''}
                    <p>${item.description}</p>
                    <div class="item-rating-row" data-id="${item._id}" style="display:flex;align-items:center;gap:6px;margin:8px 0 10px;cursor:pointer;" title="Click to view reviews or rate">
                        <div class="stars" style="color:${hasRatings ? '#ffb703' : '#d1d5db'};font-size:13px;">
                            ${starsHtml}
                        </div>
                        <span class="rating-val" style="font-weight:${hasRatings ? '700' : '500'};color:${hasRatings ? '#2c3e50' : '#888'};font-size:${hasRatings ? '13px' : '12px'};">${ratingScore}</span>
                        <span class="review-count-val" style="color:#888;font-size:12px;">${hasRatings ? `(${reviewCount})` : ''}</span>
                        <span style="margin-left:auto;font-size:12px;color:#ff8c42;font-weight:600;display:flex;align-items:center;gap:4px;">
                            <i class="far fa-comment-dots"></i> Reviews
                        </span>
                    </div>
                    <div class="item-option-slot">
                        ${variantSelectHtml || wholeOptionBadgeHtml || stockBadge}
                    </div>
                    <div class="item-footer">
                        ${priceHtml}
                        <div style="display:flex;align-items:center;gap:6px;margin-left:auto;">
                            ${qtyHtml}
                            <button class="add-btn"
                                data-id="${item._id}"
                                data-name="${item.name}"
                                data-image="${item.image}"
                                data-legacy-price="${item.price}"
                                data-variant="${defaultVariant}"
                                data-price="${defaultPrice}"
                                data-whole-weight="${wholeWeight}"
                                ${btnDisabled}>
                                ${btnText}
                            </button>
                        </div>
                    </div>
                </div>
            `;

            // Wire up review modal trigger
            const ratingRow = card.querySelector('.item-rating-row');
            if (ratingRow) {
                ratingRow.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openReviewsModal(item);
                });
            }

            // Wire up variant dropdown change
            const variantSel = card.querySelector('.variant-select');
            const qtySelect  = card.querySelector('.qty-select');
            const priceEl    = card.querySelector('.item-price-display');
            const addBtn     = card.querySelector('.add-btn');

            if (variantSel) {
                variantSel.addEventListener('change', () => {
                    const v          = variantSel.value;
                    const newPrice   = v === 'piece' ? item.piecePrice : item.wholePrice;
                    const newStock   = v === 'piece' ? item.pieceStock : item.wholeStock;

                    if (priceEl) priceEl.textContent = `Rs ${newPrice}`;
                    addBtn.dataset.price   = newPrice;
                    addBtn.dataset.variant = v;

                    if (qtySelect) {
                        const prevQty = qtySelect.value;
                        qtySelect.innerHTML = buildQtyOptions(newStock);
                        // Restore previous qty if still within new max
                        if (prevQty <= newStock) qtySelect.value = prevQty;
                    }
                });
            }

            // Wire up Add button
            addBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (addBtn.disabled) return;

                const qty     = qtySelect ? parseInt(qtySelect.value, 10) : 1;
                const price   = addBtn.dataset.price;
                const variant = addBtn.dataset.variant;
                const label   = variant === 'piece' ? ' (Piece)' : variant === 'whole' ? ' (Whole)' : '';

                if (!window.cartSystem) return;
                window.cartSystem.addItem({
                    id:       item._id,
                    name:     item.name + label,
                    image:    imgSrc,
                    price:    `Rs ${price}`,
                    quantity: qty,
                    variant:  variant,
                    weight:   variant === 'whole' ? wholeWeight : 0,
                });
            });

            grid.appendChild(card);
        });
    }


    // AI Search

    function abortInFlightSearch() {
        activeSearchSeq += 1;
        if (activeSearchController) {
            activeSearchController.abort();
            activeSearchController = null;
        }
    }

    async function performAISearch(query) {
        abortInFlightSearch();
        const requestSeq = activeSearchSeq;
        const controller = new AbortController();
        activeSearchController = controller;

        showAILoadingState();
        resetCategoryFilter();
        aiSearchActive = true;

        try {
            const res = await fetch(`/api/products/search?q=${encodeURIComponent(query)}`, {
                signal: controller.signal,
            });
            if (!res.ok) throw new Error(`Server responded ${res.status}`);

            const data = await res.json();
            if (requestSeq !== activeSearchSeq) return;

            const { products, mode } = data;
            renderProducts(products);

            // Update the AI badge with results summary
            if (aiBadge) {
                const modeLabel = mode === 'fallback'
                    ? `<span class="ai-badge__mode ai-badge__mode--fallback" title="Gemini unavailable — showing keyword matches">⚡ Keyword match</span>`
                    : `<span class="ai-badge__mode" title="Results ranked by AI semantic relevance">✨ AI</span>`;

                aiBadge.innerHTML = `
                    <div class="ai-badge">
                        ${modeLabel}
                        <span class="ai-badge__count">${products.length} result${products.length !== 1 ? 's' : ''} for</span>
                        <span class="ai-badge__query">"${escapeMenuHtml(query)}"</span>
                        <button class="ai-badge__clear" id="ai-clear-btn" title="Clear search">✕ Clear</button>
                    </div>
                `;
                aiBadge.style.display = 'block';

                document.getElementById('ai-clear-btn')?.addEventListener('click', clearSearch);
            }

            // Keep glow active after results return
            if (searchInput) searchInput.closest('.search-bar').classList.add('ai-active');

        } catch (err) {
            if (err.name === 'AbortError' || requestSeq !== activeSearchSeq) return;
            console.error('AI search request failed:', err);
            showToast('Search unavailable — showing all items', 'warning');
            aiSearchActive = false;
            clearAIState();
            renderProducts(allProducts);
        } finally {
            if (activeSearchController === controller) {
                activeSearchController = null;
            }
        }
    }

    // Clear search

    function clearSearch() {
        debouncedAISearch.cancel();
        abortInFlightSearch();
        if (searchInput) searchInput.value = '';
        syncClearIcon();
        aiSearchActive = false;
        clearAIState();
        resetCategoryFilter();
        renderProducts(allProducts);
    }

    if (searchClearIcon) {
        searchClearIcon.addEventListener('click', clearSearch);
    }

    suggestionChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const q = (chip.getAttribute('data-query') || '').trim();
            if (!q || !searchInput) return;
            searchInput.value = q;
            syncClearIcon();
            debouncedAISearch.cancel();
            performAISearch(q);
        });
    });

    // Category filter (client-side)

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            debouncedAISearch.cancel();
            abortInFlightSearch();

            // If AI search is active, clear it when user clicks a category
            if (aiSearchActive) {
                aiSearchActive = false;
                clearAIState();
                if (searchInput) searchInput.value = '';
                syncClearIcon();
            }

            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const filterValue = btn.getAttribute('data-filter');
            const query = searchInput ? searchInput.value : '';
            filterAndSearchItems(filterValue, query);
        });
    });

    // Search input (debounced; routes to AI or client-side)

    const debouncedAISearch = debounce(async (query) => {
        if (query.length < 2) {
            abortInFlightSearch();
            aiSearchActive = false;
            clearAIState();
            const activeBtn = document.querySelector('.filter-btn.active');
            const filterValue = activeBtn ? activeBtn.getAttribute('data-filter') : 'all';
            filterAndSearchItems(filterValue, query);
            return;
        }
        await performAISearch(query);
    }, 600);

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.trim();
            syncClearIcon();

            if (!query) {
                // Cleared input — cancel pending AI call and immediately show all products
                debouncedAISearch.cancel();
                abortInFlightSearch();
                aiSearchActive = false;
                clearAIState();
                resetCategoryFilter();
                renderProducts(allProducts);
                return;
            }

            debouncedAISearch(query);
        });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const query = searchInput.value.trim();
            debouncedAISearch.cancel();
            if (!query) {
                clearSearch();
            } else if (query.length < 2) {
                abortInFlightSearch();
                aiSearchActive = false;
                clearAIState();
                const activeBtn = document.querySelector('.filter-btn.active');
                const filterValue = activeBtn ? activeBtn.getAttribute('data-filter') : 'all';
                filterAndSearchItems(filterValue, query);
            } else {
                performAISearch(query);
            }
        });
    }

    // Client-side filter (when AI is inactive)

    function filterAndSearchItems(category, searchText) {
        const q = searchText ? searchText.toLowerCase().trim() : '';

        const filtered = allProducts.filter(item => {
            const itemCategory = (item.category || '').toLowerCase();
            const itemName = (item.name || '').toLowerCase();
            const itemDesc = (item.description || '').toLowerCase();

            const matchesCategory = (category === 'all' || itemCategory.includes(category) || category.includes(itemCategory));
            const matchesSearch = !q || (itemName.includes(q) || itemDesc.includes(q));

            return matchesCategory && matchesSearch;
        });

        renderProducts(filtered);
    }

    // Product reviews & rating modal

    function getStarIcons(rating) {
        const r = Math.round((Number(rating) || 0) * 2) / 2;
        let html = '';
        for (let i = 1; i <= 5; i++) {
            if (r >= i) {
                html += '<i class="fas fa-star"></i>';
            } else if (r >= i - 0.5) {
                html += '<i class="fas fa-star-half-alt"></i>';
            } else {
                html += '<i class="far fa-star"></i>';
            }
        }
        return html;
    }

    async function openReviewsModal(item) {
        const overlay = document.getElementById('review-modal-overlay');
        const modalBody = document.getElementById('review-modal-body');
        const closeBtn = document.getElementById('review-modal-close');
        if (!overlay || !modalBody) return;

        // Show overlay
        overlay.classList.add('show');

        // Close handlers
        const closeModal = () => {
            overlay.classList.remove('show');
        };
        if (closeBtn) closeBtn.onclick = closeModal;
        overlay.onclick = (e) => {
            if (e.target === overlay) closeModal();
        };

        const reviewCount = item.numReviews || 0;
        const hasRatings  = reviewCount > 0;
        const ratingVal   = hasRatings ? Number(item.rating).toFixed(1) : '—';
        const resolvedImg = (item.image && (item.image.startsWith('http') || item.image.startsWith('/') || item.image.startsWith('img/')))
            ? item.image
            : (item.image ? `/uploads/${item.image}` : 'img/donuts.jpg');

        modalBody.innerHTML = `
            <!-- Product Summary Header -->
            <div class="review-product-summary">
                <img src="${resolvedImg}" alt="${item.name}" class="review-product-img" onerror="this.src='img/donuts.jpg'">
                <div class="review-product-info">
                    <h4>${item.name}</h4>
                    <div class="review-rating-score">
                        <span class="score-num" id="modal-score-num" style="${hasRatings ? '' : 'color:#888;'}">${ratingVal}</span>
                        <div class="stars" id="modal-score-stars" style="color:${hasRatings ? '#ffb703' : '#d1d5db'};">${getStarIcons(hasRatings ? item.rating : 0)}</div>
                        <span style="color:#888; font-size:12px;" id="modal-score-count">${hasRatings ? `(${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'})` : '(No ratings yet)'}</span>
                    </div>
                </div>
            </div>

            <!-- Review Form Container -->
            <div id="modal-review-form-container">
                <div style="text-align:center; padding:15px; color:#888;">Checking review eligibility...</div>
            </div>

            <!-- Customer Reviews List -->
            <div class="reviews-list-title">
                <i class="fas fa-comments" style="color:#ff8c42;"></i> Customer Reviews
            </div>
            <div id="modal-reviews-list">
                <div style="text-align:center; padding:15px; color:#888;">Loading reviews...</div>
            </div>
        `;

        const token = localStorage.getItem('cloudbakes_token');
        const formContainer = document.getElementById('modal-review-form-container');
        const reviewsList = document.getElementById('modal-reviews-list');

        // Step 1: Check eligibility
        let canReview = false;
        let existingReview = null;

        if (token) {
            try {
                const canRes = await fetch(`/api/products/${item._id}/can-review`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (canRes.ok) {
                    const canData = await canRes.json();
                    canReview = canData.canReview;
                    existingReview = canData.existingReview;
                }
            } catch (e) {
                console.error('Error checking can-review:', e);
            }
        }

        // Render Review Form or Notice
        if (!token) {
            formContainer.innerHTML = `
                <div class="verified-alert" style="background:#fff8e7; border-color:#ffe3a8; color:#9c6500;">
                    <i class="fas fa-lock" style="font-size:18px;"></i>
                    <div>
                        <strong>Sign in to leave a review:</strong> Only verified customers who have purchased this treat can submit ratings.
                        <a href="login.html" style="color:#ff8c42; font-weight:700; margin-left:4px;">Log In</a>
                    </div>
                </div>
            `;
        } else if (!canReview) {
            formContainer.innerHTML = `
                <div class="verified-alert">
                    <i class="fas fa-shield-alt" style="font-size:18px;"></i>
                    <div>
                        <strong>Verified Purchases Only:</strong> You haven't ordered this item yet. Purchase it to unlock rating and review privileges!
                    </div>
                </div>
            `;
        } else {
            // Customer is eligible to rate!
            let currentRating = existingReview ? existingReview.rating : 5;
            const currentComment = existingReview ? (existingReview.comment || '') : '';
            const submitLabel = existingReview ? 'Update My Review' : 'Submit Review';

            formContainer.innerHTML = `
                <div class="review-form-card">
                    <div class="review-form-title">
                        <i class="fas fa-edit" style="color:#ff8c42;"></i>
                        ${existingReview ? 'Update Your Review' : 'Rate Your Experience'}
                        <span class="verified-badge" style="margin-left:auto;"><i class="fas fa-check-circle"></i> Verified Buyer</span>
                    </div>
                    <div class="star-rating-select" id="star-picker">
                        <i class="fas fa-star ${currentRating >= 1 ? 'active' : ''}" data-val="1"></i>
                        <i class="fas fa-star ${currentRating >= 2 ? 'active' : ''}" data-val="2"></i>
                        <i class="fas fa-star ${currentRating >= 3 ? 'active' : ''}" data-val="3"></i>
                        <i class="fas fa-star ${currentRating >= 4 ? 'active' : ''}" data-val="4"></i>
                        <i class="fas fa-star ${currentRating >= 5 ? 'active' : ''}" data-val="5"></i>
                    </div>
                    <textarea class="review-comment-input" id="review-comment-text" placeholder="Tell other foodies what you thought of the taste, freshness, and texture (optional)...">${currentComment}</textarea>
                    <div style="display:flex; justify-content:flex-end;">
                        <button class="review-submit-btn" id="modal-submit-review-btn">
                            <i class="fas fa-paper-plane"></i> ${submitLabel}
                        </button>
                    </div>
                </div>
            `;

            // Wire star rating picker
            const starPicker = document.getElementById('star-picker');
            const stars = starPicker.querySelectorAll('i');

            const updateStars = (val) => {
                currentRating = val;
                stars.forEach((s, idx) => {
                    if (idx < val) s.classList.add('active');
                    else s.classList.remove('active');
                });
            };

            stars.forEach(s => {
                const v = parseInt(s.dataset.val);
                s.addEventListener('mouseover', () => {
                    stars.forEach((st, idx) => {
                        if (idx < v) st.classList.add('hover');
                        else st.classList.remove('hover');
                    });
                });
                s.addEventListener('mouseout', () => {
                    stars.forEach(st => st.classList.remove('hover'));
                });
                s.addEventListener('click', () => {
                    updateStars(v);
                });
            });

            // Wire submit button
            const submitBtn = document.getElementById('modal-submit-review-btn');
            submitBtn.addEventListener('click', async () => {
                const commentVal = document.getElementById('review-comment-text').value.trim();
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';

                try {
                    const res = await fetch(`/api/products/${item._id}/reviews`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ rating: currentRating, comment: commentVal })
                    });

                    const data = await res.json();
                    if (data.success) {
                        showToast(data.message || 'Review submitted successfully!', 'success');

                        // Update product memory and cache
                        item.rating = data.newRating;
                        item.numReviews = data.numReviews;
                        const cachedIdx = allProducts.findIndex(p => p._id.toString() === item._id.toString());
                        if (cachedIdx !== -1) {
                            allProducts[cachedIdx].rating = data.newRating;
                            allProducts[cachedIdx].numReviews = data.numReviews;
                            localStorage.setItem(MENU_CACHE_KEY, JSON.stringify(allProducts));
                        }

                        // Update UI in menu card
                        const menuCard = document.querySelector(`.menu-item[data-id="${item._id}"]`);
                        if (menuCard) {
                            const starsEl = menuCard.querySelector('.item-rating-row .stars');
                            const valEl = menuCard.querySelector('.rating-val');
                            const countEl = menuCard.querySelector('.review-count-val');
                            if (starsEl) {
                                starsEl.style.color = '#ffb703';
                                starsEl.innerHTML = getStarIcons(data.newRating);
                            }
                            if (valEl) {
                                valEl.style.fontWeight = '700';
                                valEl.style.color = '#2c3e50';
                                valEl.style.fontSize = '13px';
                                valEl.textContent = Number(data.newRating).toFixed(1);
                            }
                            if (countEl) countEl.textContent = `(${data.numReviews})`;
                        }

                        // Update modal summary
                        const scoreNumEl = document.getElementById('modal-score-num');
                        const scoreStarsEl = document.getElementById('modal-score-stars');
                        if (scoreNumEl) {
                            scoreNumEl.style.color = '#ff8c42';
                            scoreNumEl.textContent = Number(data.newRating).toFixed(1);
                        }
                        if (scoreStarsEl) {
                            scoreStarsEl.style.color = '#ffb703';
                            scoreStarsEl.innerHTML = getStarIcons(data.newRating);
                        }
                        document.getElementById('modal-score-count').textContent = `(${data.numReviews} ${data.numReviews === 1 ? 'review' : 'reviews'})`;

                        // Refresh reviews list
                        loadReviewsList(item._id);

                        submitBtn.disabled = false;
                        submitBtn.innerHTML = '<i class="fas fa-check"></i> Submitted!';
                        submitBtn.style.background = '#2ed573';
                        setTimeout(() => {
                            submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Update My Review';
                            submitBtn.style.background = 'linear-gradient(135deg, #ff8c42, #ff6b6b)';
                        }, 2000);
                    } else {
                        showToast(data.message || 'Failed to submit review', 'error');
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Try Again';
                    }
                } catch (err) {
                    console.error('Error submitting review:', err);
                    showToast('Network error while saving review', 'error');
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Try Again';
                }
            });
        }

        // Step 2: Fetch and render customer reviews
        async function loadReviewsList(productId) {
            try {
                const res = await fetch(`/api/products/${productId}/reviews`);
                const data = await res.json();
                const listEl = document.getElementById('modal-reviews-list');
                if (!listEl) return;

                if (data.success && data.reviews && data.reviews.length > 0) {
                    listEl.innerHTML = data.reviews.map(r => {
                        const stars = getStarIcons(r.rating);
                        const dateStr = new Date(r.createdAt).toLocaleDateString('en-US', {
                            month: 'short', day: 'numeric', year: 'numeric'
                        });
                        return `
                            <div class="review-item">
                                <div class="review-item-header">
                                    <span class="reviewer-name">
                                        <i class="fas fa-user-circle" style="color:#aaa;"></i> ${r.userName || 'Customer'}
                                        <span class="verified-badge"><i class="fas fa-check-circle"></i> Verified Buyer</span>
                                    </span>
                                    <span class="review-item-date">${dateStr}</span>
                                </div>
                                <div class="review-item-stars">${stars}</div>
                                ${r.comment ? `<div class="review-item-comment">"${r.comment}"</div>` : '<div class="review-item-comment" style="color:#999;font-style:italic;">Rated without written review</div>'}
                            </div>
                        `;
                    }).join('');
                } else {
                    listEl.innerHTML = `
                        <div style="text-align:center; padding:24px 15px; color:#888;">
                            <i class="far fa-star" style="font-size:28px; color:#ddd; margin-bottom:8px; display:block;"></i>
                            No customer reviews yet. Be the first verified buyer to share your feedback!
                        </div>
                    `;
                }
            } catch (e) {
                console.error('Error loading reviews list:', e);
                const listEl = document.getElementById('modal-reviews-list');
                if (listEl) listEl.innerHTML = '<div style="color:#e74c3c; text-align:center; padding:15px;">Could not load reviews.</div>';
            }
        }

        loadReviewsList(item._id);
    }

    loadProducts();
});