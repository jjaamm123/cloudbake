document.addEventListener('DOMContentLoaded', async () => {
    const filterBtns = document.querySelectorAll('.filter-btn');
    const searchInput = document.getElementById('menu-search');
    const grid = document.getElementById('menu-items-grid');
    let allProducts = [];

    // Fetch and render products
    async function loadProducts() {
        if (grid) grid.innerHTML = '<p>Loading our delicious menu...</p>';
        try {
            const res = await fetch('http://localhost:5000/api/products');
            allProducts = await res.json();
            renderProducts(allProducts);
        } catch (error) {
            console.error('Failed to load menu:', error);
            if (grid) grid.innerHTML = '<p>Sorry, we could not load the menu at this time. Please try again later.</p>';
        }
    }

    function renderProducts(products) {
        if (!grid) return;
        grid.innerHTML = '';
        
        if (products.length === 0) {
            grid.innerHTML = '<p>No items found matching your criteria.</p>';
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

        // Re-attach add-to-cart event listeners for the new dynamic buttons if cartSystem is ready
        // But usually event delegation handles it in cart.js, so we might not need to do anything here.
    }

    // 1. Filter by Category Button
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const filterValue = btn.getAttribute('data-filter');
            filterAndSearchItems(filterValue, searchInput ? searchInput.value : '');
        });
    });

    // 2. Filter by Search Bar
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const activeBtn = document.querySelector('.filter-btn.active');
            const filterValue = activeBtn ? activeBtn.getAttribute('data-filter') : 'all';
            
            filterAndSearchItems(filterValue, e.target.value);
        });
    }

    // 3. The Master Filter Function
    function filterAndSearchItems(category, searchText) {
        const query = searchText ? searchText.toLowerCase().trim() : '';

        const filtered = allProducts.filter(item => {
            const itemCategory = (item.category || '').toLowerCase();
            const itemName = (item.name || '').toLowerCase();
            const itemDesc = (item.description || '').toLowerCase();

            // Check if it matches the button category
            const matchesCategory = (category === 'all' || itemCategory.includes(category) || category.includes(itemCategory));
            // Check if it matches the search text
            const matchesSearch = (itemName.includes(query) || itemDesc.includes(query));

            return matchesCategory && matchesSearch;
        });

        renderProducts(filtered);
    }

    // Initialize
    loadProducts();
});