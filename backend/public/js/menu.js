document.addEventListener('DOMContentLoaded', async () => {
    const filterBtns = document.querySelectorAll('.filter-btn');
    const searchInput = document.getElementById('menu-search');
    const grid = document.getElementById('menu-items-grid');
    const aiBadge = document.getElementById('ai-search-badge');
    let allProducts = [];
    let aiSearchActive = false; // Track whether AI results are currently displayed

    // ── Utility: debounce ──────────────────────────────────────────────────
    function debounce(fn, delay) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
    }

    // ── Utility: show toast (reuses existing global if present) ───────────
    function showToast(message, type = 'info') {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.className = `toast toast-${type} show`;
        setTimeout(() => toast.classList.remove('show'), 4000);
    }

    // ── Utility: reset category filter buttons to "All Items" ────────────
    function resetCategoryFilter() {
        filterBtns.forEach(b => b.classList.remove('active'));
        const allBtn = document.querySelector('.filter-btn[data-filter="all"]');
        if (allBtn) allBtn.classList.add('active');
    }

    // ── Loading skeleton for AI search state ──────────────────────────────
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

    // ── Clear AI UI state ─────────────────────────────────────────────────
    function clearAIState() {
        if (aiBadge) {
            aiBadge.innerHTML = '';
            aiBadge.style.display = 'none';
        }
        if (searchInput) searchInput.closest('.search-bar').classList.remove('ai-active');
    }

    // ─────────────────────────────────────────────────────────────────────
    // FETCH & RENDER
    // ─────────────────────────────────────────────────────────────────────

    // ── LocalStorage cache key ─────────────────────────────────────────────
    const MENU_CACHE_KEY = 'cloudbake_menu';

    async function loadProducts() {
        // ── Step 1: Serve cached data instantly (stale-while-revalidate) ──────
        const cached = localStorage.getItem(MENU_CACHE_KEY);
        if (cached) {
            try {
                allProducts = JSON.parse(cached);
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

        // ── Step 2: Fetch fresh data in the background ─────────────────────────
        try {
            const res = await fetch('/api/products');
            const freshProducts = await res.json();

            // Only re-render if the data has actually changed (avoids DOM thrashing)
            const freshJSON = JSON.stringify(freshProducts);
            if (freshJSON !== cached) {
                allProducts = freshProducts;
                localStorage.setItem(MENU_CACHE_KEY, freshJSON);
                renderProducts(allProducts);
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
            grid.innerHTML = `
                <div class="no-results">
                    <i class="fas fa-search"></i>
                    <p>No items found matching your criteria.</p>
                </div>`;
            return;
        }

        products.forEach(item => {
            const hasPiece = item.sellAsPiece && item.pieceStock > 0;
            const hasWhole = item.sellAsWhole && item.wholeStock > 0;
            const hasOptions = hasPiece || hasWhole;

            // ── Determine default variant, price, and stock ───────────────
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

            // ── Stock badge (for legacy single-price items only) ──────────
            const stockBadge = (!hasOptions && item.stock > 0)
                ? `<span class="stock-badge" style="background:#f1c40f;color:#333;padding:2px 8px;border-radius:12px;font-size:12px;margin-top:5px;display:inline-block;">Only ${item.stock} left!</span>`
                : (!hasOptions && item.stock === 0)
                    ? `<span class="stock-badge out-of-stock" style="background:#e74c3c;color:white;padding:2px 8px;border-radius:12px;font-size:12px;margin-top:5px;display:inline-block;">Sold Out</span>`
                    : '';

            // ── Build quantity <option> list ──────────────────────────────
            const buildQtyOptions = (max) => {
                if (!max || max <= 0) return '<option value="0" disabled>Out of stock</option>';
                return Array.from({ length: Math.min(max, 20) }, (_, i) =>
                    `<option value="${i + 1}">${i + 1}</option>`
                ).join('');
            };

            // ── Variant selector (only shown when both options active) ─────
            const variantSelectHtml = (hasPiece && hasWhole) ? `
                <select class="variant-select" data-id="${item._id}"
                        data-piece-price="${item.piecePrice}" data-piece-stock="${item.pieceStock}"
                        data-whole-price="${item.wholePrice}" data-whole-stock="${item.wholeStock}"
                        style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:8px;font-size:13px;margin-bottom:6px;cursor:pointer;">
                    <option value="piece">🍰 Piece — Rs ${item.piecePrice}</option>
                    <option value="whole">🎂 Whole Cake — Rs ${item.wholePrice}</option>
                </select>` : '';

            // ── Price display ─────────────────────────────────────────────
            const priceHtml = (hasPiece && hasWhole)
                ? `<span class="price item-price-display" data-id="${item._id}">Rs ${item.piecePrice}</span>`
                : `<span class="price">Rs ${defaultPrice}</span>`;

            // ── Quantity selector ─────────────────────────────────────────
            const qtyHtml = hasOptions ? `
                <select class="qty-select" data-id="${item._id}"
                        style="width:64px;padding:6px 4px;border:1px solid #ddd;border-radius:8px;font-size:13px;cursor:pointer;">
                    ${buildQtyOptions(defaultStock)}
                </select>` : '';

            // ── Add button ────────────────────────────────────────────────
            const btnDisabled = (isOutOfStock && !hasOptions) ? 'disabled style="background:#ccc;cursor:not-allowed;"' : '';
            const btnText     = (isOutOfStock && !hasOptions) ? '<i class="fas fa-times"></i> Sold Out' : '<i class="fas fa-plus"></i> Add';

            const card = document.createElement('div');
            card.className = 'menu-item';
            card.setAttribute('data-category', item.category || 'cakes');
            card.style.opacity = cardOpacity;

            card.innerHTML = `
                <div class="item-image">
                    <img src="${item.image}" alt="${item.name}" onerror="this.src='https://via.placeholder.com/400x300?text=Cake'">
                    ${item.isSpecial ? '<div class="item-badge">Special</div>' : ''}
                </div>
                <div class="item-content">
                    <h3>${item.name}</h3>
                    <p>${item.description}</p>
                    ${stockBadge}
                    ${variantSelectHtml}
                    <div class="item-footer" style="margin-top:15px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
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
                                ${btnDisabled}>
                                ${btnText}
                            </button>
                        </div>
                    </div>
                </div>
            `;

            // ── Wire up variant dropdown change ───────────────────────────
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

            // ── Wire up Add button ────────────────────────────────────────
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
                    image:    item.image,
                    price:    `Rs ${price}`,
                    quantity: qty,
                    variant:  variant,
                });
            });

            grid.appendChild(card);
        });
    }


    // ─────────────────────────────────────────────────────────────────────
    // AI SEARCH
    // ─────────────────────────────────────────────────────────────────────

    async function performAISearch(query) {
        showAILoadingState();
        resetCategoryFilter();
        aiSearchActive = true;

        try {
            const res = await fetch(`/api/products/search?q=${encodeURIComponent(query)}`);
            if (!res.ok) throw new Error(`Server responded ${res.status}`);

            const data = await res.json();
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
                        <span class="ai-badge__query">"${query}"</span>
                        <button class="ai-badge__clear" id="ai-clear-btn" title="Clear search">✕ Clear</button>
                    </div>
                `;
                aiBadge.style.display = 'block';

                document.getElementById('ai-clear-btn')?.addEventListener('click', clearSearch);
            }

            // Keep glow active after results return
            if (searchInput) searchInput.closest('.search-bar').classList.add('ai-active');

        } catch (err) {
            console.error('AI search request failed:', err);
            showToast('Search unavailable — showing all items', 'warning');
            aiSearchActive = false;
            clearAIState();
            renderProducts(allProducts);
        }
    }

    // ─────────────────────────────────────────────────────────────────────
    // CLEAR SEARCH
    // ─────────────────────────────────────────────────────────────────────

    function clearSearch() {
        if (searchInput) searchInput.value = '';
        aiSearchActive = false;
        clearAIState();
        resetCategoryFilter();
        renderProducts(allProducts);
    }

    // ─────────────────────────────────────────────────────────────────────
    // CATEGORY FILTER (client-side, works on allProducts)
    // ─────────────────────────────────────────────────────────────────────

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // If AI search is active, clear it when user clicks a category
            if (aiSearchActive) {
                aiSearchActive = false;
                clearAIState();
                if (searchInput) searchInput.value = '';
            }

            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const filterValue = btn.getAttribute('data-filter');
            const query = searchInput ? searchInput.value : '';
            filterAndSearchItems(filterValue, query);
        });
    });

    // ─────────────────────────────────────────────────────────────────────
    // SEARCH INPUT — debounced, routes to AI or client-side
    // ─────────────────────────────────────────────────────────────────────

    const debouncedAISearch = debounce(async (query) => {
        if (query.length < 2) {
            // Short query — revert to client-side filter (no AI call)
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

            if (!query) {
                // Cleared input — immediately show all products
                aiSearchActive = false;
                clearAIState();
                resetCategoryFilter();
                renderProducts(allProducts);
                return;
            }

            debouncedAISearch(query);
        });
    }

    // ─────────────────────────────────────────────────────────────────────
    // CLIENT-SIDE FILTER (used when AI is NOT active)
    // ─────────────────────────────────────────────────────────────────────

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

    // ─────────────────────────────────────────────────────────────────────
    // INIT
    // ─────────────────────────────────────────────────────────────────────

    loadProducts();
});