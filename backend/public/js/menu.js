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
            const isOutOfStock = item.stock === 0;
            const stockBadge = isOutOfStock
                ? `<span class="stock-badge out-of-stock" style="background: #e74c3c; color: white; padding: 2px 8px; border-radius: 12px; font-size: 12px; margin-top: 5px; display: inline-block;">Sold Out</span>`
                : (item.stock > 0 ? `<span class="stock-badge" style="background: #f1c40f; color: #333; padding: 2px 8px; border-radius: 12px; font-size: 12px; margin-top: 5px; display: inline-block;">Only ${item.stock} left!</span>` : '');

            const cardOpacity = isOutOfStock ? '0.6' : '1';
            const buttonDisabled = isOutOfStock ? 'disabled style="background: #ccc; cursor: not-allowed;"' : '';
            const buttonText = isOutOfStock ? '<i class="fas fa-times"></i> Sold Out' : '<i class="fas fa-plus"></i> Add';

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
                    <div class="item-footer" style="margin-top: 15px;">
                        <span class="price">Rs ${item.price}</span>
                        <button class="add-btn"
                            data-id="${item._id}"
                            data-name="${item.name}"
                            data-price="${item.price}"
                            data-image="${item.image}"
                            ${buttonDisabled}>
                            ${buttonText}
                        </button>
                    </div>
                </div>
            `;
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