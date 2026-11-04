class ShoppingCart {
    constructor() {
        this.storageKey = 'cloudbakes_cart';
        this.cart = this.loadCart();
        this.menuCache = null;
        this.menuCacheTime = 0;
        this.initCart();
    }

    getCurrentUserId() {
        try {
            const userStr = localStorage.getItem('cloudbakes_user');
            if (!userStr) return '';
            const user = JSON.parse(userStr);
            return user._id || user.email || '';
        } catch (e) {
            return '';
        }
    }

    loadCart() {
        try {
            const currentUserId = this.getCurrentUserId();
            const lastCartUser = localStorage.getItem('cloudbakes_cart_user');

            // If an account switch occurred or cart belonged to a different account, clear cart
            if (lastCartUser !== null && lastCartUser !== currentUserId) {
                localStorage.removeItem(this.storageKey);
                localStorage.setItem('cloudbakes_cart_user', currentUserId);
                return [];
            }

            // Sync user tracker
            localStorage.setItem('cloudbakes_cart_user', currentUserId);

            const savedCart = localStorage.getItem(this.storageKey);
            return savedCart ? JSON.parse(savedCart) : [];
        } catch (e) {
            console.error('Error loading cart:', e);
            return [];
        }
    }

    saveCart() {
        try {
            const currentUserId = this.getCurrentUserId();
            localStorage.setItem('cloudbakes_cart_user', currentUserId);
            localStorage.setItem(this.storageKey, JSON.stringify(this.cart));
            this.updateCartCount();
        } catch (e) {
            console.error('Error saving cart:', e);
        }
    }

    initCart() {
        this.updateCartCount();
        this.setupEventListeners();
        this.renderCart();
    }

    setupEventListeners() {
        const cartBtn     = document.querySelector('.cart-btn');
        const cartOverlay = document.getElementById('cart-overlay');
        const cartSidebar = document.getElementById('cart-sidebar');
        const closeCart   = document.getElementById('close-cart');

        if (cartBtn) {
            const newBtn = cartBtn.cloneNode(true);
            cartBtn.parentNode.replaceChild(newBtn, cartBtn);

            newBtn.addEventListener('click', (e) => {
                e.preventDefault();
                cartSidebar.classList.add('active');
                cartOverlay.classList.add('active');
                this.renderCart();
            });
        }

        if (closeCart) {
            closeCart.addEventListener('click', () => {
                cartSidebar.classList.remove('active');
                cartOverlay.classList.remove('active');
            });
        }

        if (cartOverlay) {
            cartOverlay.addEventListener('click', () => {
                cartSidebar.classList.remove('active');
                cartOverlay.classList.remove('active');
            });
        }

        document.addEventListener('click', (e) => {
            const addBtn = e.target.closest('.add-btn');
            if (!addBtn) return;
            e.preventDefault();

            let itemContainer = addBtn.closest('.item-card')  ||
                                addBtn.closest('.menu-item')  ||
                                addBtn.parentElement.parentElement;

            if (!itemContainer) {
                console.error('Could not find item container for:', addBtn);
                return;
            }

            const itemName  = addBtn.dataset.item ||
                            itemContainer.querySelector('h3')?.textContent ||
                            'Unknown Item';
            const itemImage = itemContainer.querySelector('img')?.src || '';
            const itemPrice = itemContainer.querySelector('.price')?.textContent || 'Rs 0';

            this.addItem({
                id:       addBtn.dataset.id || this.generateItemId(itemName),
                name:     itemName,
                image:    itemImage,
                price:    itemPrice,
                quantity: 1
            });
        });

        const checkoutBtn = document.getElementById('checkout-btn');
        if (checkoutBtn) {
            const newBtn = checkoutBtn.cloneNode(true);
            checkoutBtn.parentNode.replaceChild(newBtn, checkoutBtn);

            newBtn.addEventListener('click', () => {
                if (this.cart.length === 0) {
                    this.showToast('Your cart is empty!', 'error');
                    return;
                }
                this.checkUserLogin();
            });
        }
    }

    generateItemId(name) {
        return name.toLowerCase()
            .replace(/\s+/g, '-')
            .replace(/[^\w-]/g, '')
            .substring(0, 50);
    }

    async addItem(newItem) {
        const existingItem = this.cart.find(item => 
            (item.id === newItem.id || item.name === newItem.name) && 
            item.variant === (newItem.variant || '')
        );
        const requestedQuantity = existingItem ? existingItem.quantity + newItem.quantity : newItem.quantity;

        try {
            const products = await this.fetchMenu();
            const product = products.find(p => p._id === newItem.id || p.name === newItem.name);

            if (product) {
                let availableStock;
                if (newItem.variant === 'piece') {
                    availableStock = product.pieceStock;
                } else if (newItem.variant === 'whole') {
                    availableStock = product.wholeStock;
                } else {
                    availableStock = product.stock;
                }

                if (availableStock !== undefined && availableStock < requestedQuantity) {
                    this.showToast(`Sorry, only ${availableStock} available in stock!`, 'error');
                    return;
                }
            }
        } catch (error) {
            console.error('Error fetching stock:', error);
        }

        if (existingItem) {
            existingItem.quantity += newItem.quantity;
        } else {
            this.cart.push({ ...newItem, variant: newItem.variant || '' });
        }

        this.saveCart();
        this.updateCartCount();

        const cartSidebar = document.getElementById('cart-sidebar');
        if (cartSidebar && cartSidebar.classList.contains('active')) {
            this.renderCart();
        }

        this.showToast(`${newItem.name} added to cart!`);
    }

    removeItem(itemId) {
        this.cart = this.cart.filter(item => item.id !== itemId && item.name !== itemId);
        this.saveCart();
        this.updateCartCount();
        this.renderCart();
    }

    async updateQuantity(itemId, change) {
        const item = this.cart.find(i => i.id === itemId || i.name === itemId);
        if (item) {
            const requestedQuantity = item.quantity + change;
            
            if (change > 0) {
                try {
                    const products = await this.fetchMenu();
                    const product = products.find(p => p._id === itemId || p.name === item.name);

                    if (product) {
                        let availableStock;
                        if (item.variant === 'piece') {
                            availableStock = product.pieceStock;
                        } else if (item.variant === 'whole') {
                            availableStock = product.wholeStock;
                        } else {
                            availableStock = product.stock;
                        }

                        if (availableStock !== undefined && availableStock < requestedQuantity) {
                            this.showToast(`Sorry, only ${availableStock} available in stock!`, 'error');
                            return;
                        }
                    }
                } catch (error) {
                    console.error('Error fetching stock:', error);
                }
            }

            item.quantity = requestedQuantity;
            if (item.quantity <= 0) {
                this.removeItem(itemId);
            } else {
                this.saveCart();
                this.updateCartCount();
                this.renderCart();
            }
        }
    }

    updateCartCount() {
        const cartCount = document.querySelector('.cart-count');
        if (cartCount) {
            cartCount.textContent = this.cart.reduce((sum, item) => sum + item.quantity, 0);
        }
    }

    calculateTotal() {
        return this.cart.reduce((total, item) => {
            const priceText = item.price.toString().toLowerCase();
            let price = 0;

            if (priceText.includes('rs') || priceText.includes('npr')) {
                const match = priceText.match(/(\d+\.?\d*)/);
                price = match ? parseFloat(match[1]) : 0;
                const forMatch = priceText.match(/for\s+(\d+)/);
                if (forMatch) price = price / parseInt(forMatch[1]);
            } else if (priceText.includes('$')) {
                const match = priceText.match(/(\d+\.?\d*)/);
                price = (match ? parseFloat(match[1]) : 0) * 135;
            } else {
                price = parseFloat(item.price) || 0;
            }

            return total + (price * item.quantity);
        }, 0);
    }

    async fetchMenu() {
        const now = Date.now();
        if (this.menuCache && (now - this.menuCacheTime < 30000)) {
            return this.menuCache;
        }
        try {
            const res = await fetch('/api/products');
            if (res.ok) {
                this.menuCache = await res.json();
                this.menuCacheTime = now;
                return this.menuCache;
            }
        } catch (e) {
            console.error('Error fetching menu items:', e);
        }
        return this.menuCache || [];
    }

    // ── Dynamic recommendation algorithm based on cart contents ──
    async getRecommendations() {
        const products = await this.fetchMenu();
        if (!products || products.length === 0) return [];

        const cartNames = new Set(this.cart.map(i => i.name.toLowerCase().trim()));
        const cartIds   = new Set(this.cart.map(i => i.id));

        // 1. Identify categories and items currently in cart
        const cartCategories = new Map();
        for (const cartItem of this.cart) {
            const matched = products.find(p => 
                p._id === cartItem.id || 
                p.name.toLowerCase().trim() === cartItem.name.toLowerCase().trim()
            );
            if (matched) {
                const count = cartCategories.get(matched.category) || 0;
                cartCategories.set(matched.category, count + 1);
            }
        }

        // 2. Filter available products not already in the cart
        const candidateProducts = products.filter(p => {
            if (p.isAvailable === false) return false;
            // Check stock
            const totalStock = (p.stock || 0) + (p.pieceStock || 0) + (p.wholeStock || 0);
            if (totalStock <= 0 && p.stock !== undefined) return false;

            const nameClean = p.name.toLowerCase().trim();
            if (cartNames.has(nameClean)) return false;
            if (cartIds.has(p._id)) return false;

            return true;
        });

        // 3. Define complementary pairings in bakery
        // E.g., Cakes pair wonderfully with Pastries and Breads; Pastries pair with Donuts
        const complementaryMap = {
            'Cakes': ['Pastries', 'Donuts', 'Seasonal'],
            'Pastries': ['Cakes', 'Donuts', 'Breads'],
            'Donuts': ['Pastries', 'Breads', 'Cakes'],
            'Breads': ['Pastries', 'Cakes', 'Seasonal'],
            'Seasonal': ['Cakes', 'Pastries']
        };

        // 4. Score each candidate
        const scored = candidateProducts.map(p => {
            let score = 0;

            // Base score from rating (ratings typically 4.0 - 5.0)
            score += (p.rating || 4.5) * 2;

            // Special badge boost
            if (p.isSpecial) score += 3;

            // If cart is not empty, evaluate affinity and complementary pairing
            if (cartCategories.size > 0) {
                // If same category as something in cart: boost affinity
                if (cartCategories.has(p.category)) {
                    score += 5;
                }

                // If complementary category to cart contents: boost pairing
                for (const [inCartCat] of cartCategories.entries()) {
                    const complements = complementaryMap[inCartCat] || [];
                    if (complements.includes(p.category)) {
                        score += 4;
                    }
                }
            } else {
                // When cart is empty, prefer bestsellers / specials
                score += 2;
            }

            return { product: p, score };
        });

        // Sort descending by score
        scored.sort((a, b) => b.score - a.score);

        // Format top recommendations
        return scored.slice(0, 6).map(item => {
            const p = item.product;
            let displayPrice = `Rs ${p.price || 0}`;
            if (p.sellAsPiece && p.piecePrice) {
                displayPrice = `Rs ${p.piecePrice}`;
            } else if (p.sellAsWhole && p.wholePrice) {
                displayPrice = `Rs ${p.wholePrice}`;
            }

            let tag = '';
            if (p.isSpecial) tag = 'Chef Special';
            else if (cartCategories.has(p.category)) tag = 'Pairs Well';
            else if (p.rating >= 4.8) tag = 'Popular';
            else tag = p.category || 'Fresh';

            return {
                id:       p._id,
                name:     p.name,
                price:    displayPrice,
                image:    p.image || 'img/donut-1-svgrepo-com.svg',
                tag:      tag,
                category: p.category
            };
        });
    }

    async renderRecommendations() {
        // Track render version to cancel any stale concurrent calls
        this._recRenderSeq = (this._recRenderSeq || 0) + 1;
        const currentSeq = this._recRenderSeq;

        // Clean up all existing recommendations elements in document
        document.querySelectorAll('#cart-recommendations, .cart-recommendations').forEach(el => el.remove());

        const cartBody = document.getElementById('cart-body-inner') || document.querySelector('.cart-body');
        if (!cartBody) return;

        // Fetch dynamic recommendations strictly from our actual menu
        const recs = await this.getRecommendations();

        // If another render was triggered while fetching, abort this stale render
        if (currentSeq !== this._recRenderSeq) {
            return;
        }

        // Clean up again right before appending to guarantee exactly one section exists
        document.querySelectorAll('#cart-recommendations, .cart-recommendations').forEach(el => el.remove());

        if (!recs || recs.length === 0) return;

        const wrapper = document.createElement('div');
        wrapper.id = 'cart-recommendations';
        wrapper.className = 'cart-recommendations';

        wrapper.innerHTML = `
            <div class="cart-rec-header">
                <span class="cart-rec-title">
                    <i class="fas fa-sparkles"></i> Recommended for You
                </span>
            </div>
            <div class="cart-rec-scroll">
                ${recs.map(item => `
                    <div class="cart-rec-card">
                        <div class="cart-rec-image">
                            <img src="${item.image}" alt="${item.name}"
                                 onerror="this.src='img/donut-1-svgrepo-com.svg'">
                            ${item.tag ? `<span class="cart-rec-tag">${item.tag}</span>` : ''}
                        </div>
                        <div class="cart-rec-info">
                            <p class="cart-rec-name" title="${item.name}">${item.name}</p>
                            <p class="cart-rec-price">${item.price}</p>
                        </div>
                        <button class="cart-rec-add-btn"
                                data-rec-id="${item.id}"
                                data-rec-name="${item.name}"
                                data-rec-price="${item.price}"
                                data-rec-image="${item.image}"
                                title="Add to cart">
                            <i class="fas fa-plus"></i>
                        </button>
                    </div>
                `).join('')}
            </div>
        `;

        cartBody.appendChild(wrapper);

        wrapper.querySelectorAll('.cart-rec-add-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const b = e.currentTarget;
                this.addItem({
                    id:       b.dataset.recId,
                    name:     b.dataset.recName,
                    price:    b.dataset.recPrice,
                    image:    b.dataset.recImage,
                    quantity: 1
                });
            });
        });
    }

    renderCart() {
        const cartItems  = document.getElementById('cart-items');
        const cartEmpty  = document.getElementById('cart-empty');
        const cartTotal  = document.getElementById('cart-total-price');

        if (!cartItems || !cartEmpty || !cartTotal) return;

        cartItems.innerHTML = '';

        if (this.cart.length === 0) {
            cartEmpty.style.display  = 'flex';
            cartItems.style.display  = 'none';
            cartTotal.textContent    = 'NPR 0';
        } else {
            cartEmpty.style.display  = 'none';
            cartItems.style.display  = 'block';

            this.cart.forEach(item => {
                const variantLabel = item.variant === 'piece' ? '🍰 Piece'
                                   : item.variant === 'whole' ? '🎂 Whole Cake'
                                   : '';
                const itemElement = document.createElement('div');
                itemElement.className = 'cart-item';
                itemElement.innerHTML = `
                    <div class="cart-item-image">
                        <img src="${item.image}" alt="${item.name}"
                             onerror="this.src='img/donut-1-svgrepo-com.svg'">
                    </div>
                    <div class="cart-item-details">
                        <div class="cart-item-title">${item.name}</div>
                        ${variantLabel ? `<div style="font-size:11px;color:#888;margin-top:1px;">${variantLabel}</div>` : ''}
                        <div class="cart-item-price">${item.price}</div>
                        <div class="cart-item-controls">
                            <button class="quantity-btn decrease" data-id="${item.id}"><i class="fas fa-minus"></i></button>
                            <span class="cart-item-quantity">${item.quantity}</span>
                            <button class="quantity-btn increase" data-id="${item.id}"><i class="fas fa-plus"></i></button>
                            <button class="remove-item" data-id="${item.id}"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                `;
                cartItems.appendChild(itemElement);
            });

            cartTotal.textContent = `NPR ${Math.round(this.calculateTotal())}`;
            this.addCartEventListeners();
        }

        this.renderRecommendations();
    }

    addCartEventListeners() {
        document.querySelectorAll('.decrease').forEach(btn =>
            btn.addEventListener('click', (e) => this.updateQuantity(e.currentTarget.dataset.id, -1)));

        document.querySelectorAll('.increase').forEach(btn =>
            btn.addEventListener('click', (e) => this.updateQuantity(e.currentTarget.dataset.id, 1)));

        document.querySelectorAll('.remove-item').forEach(btn =>
            btn.addEventListener('click', (e) => {
                this.removeItem(e.currentTarget.dataset.id);
                this.showToast('Item removed', 'info');
            }));
    }

    checkUserLogin() {
        const token = localStorage.getItem('cloudbakes_token');
        if (token) {
            this.showToast('Proceeding to checkout...', 'success');
            setTimeout(() => { window.location.href = 'checkout.html'; }, 1000);
        } else {
            this.showToast('Please login to continue', 'info');
            localStorage.setItem('redirectAfterLogin', 'checkout.html');
            setTimeout(() => { window.location.href = 'login.html'; }, 1500);
        }
    }

    showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        if (toast) {
            toast.textContent = message;
            toast.className   = `toast ${type}`;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 3000);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.cartSystem = new ShoppingCart();
});
