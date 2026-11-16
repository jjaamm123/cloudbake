const hamburger = document.getElementById('hamburger');
const navMenu = document.querySelector('.nav-menu');

hamburger.addEventListener('click', () => {
    hamburger.classList.toggle('active');
    navMenu.classList.toggle('active');
});

document.addEventListener('click', (e) => {
    if (!hamburger.contains(e.target) && !navMenu.contains(e.target)) {
        hamburger.classList.remove('active');
        navMenu.classList.remove('active');
    }
});

document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const targetId = this.getAttribute('href');
        if (targetId === '#') return;
        
        const targetElement = document.querySelector(targetId);
        if (targetElement) {
            window.scrollTo({
                top: targetElement.offsetTop - 80,
                behavior: 'smooth'
            });
            
            hamburger.classList.remove('active');
            navMenu.classList.remove('active');
        }
    });
});

let cartCount = 0;
const cartCountElement = document.querySelector('.cart-count');
const toast = document.getElementById('toast');

document.querySelectorAll('.add-btn').forEach(button => {
    button.addEventListener('click', function() {
        const item = this.getAttribute('data-item');
        
        cartCount++;
        cartCountElement.textContent = cartCount;
        
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 2000);
        
        this.innerHTML = '<i class="fas fa-check"></i>';
        this.style.background = 'var(--primary)';
        
        setTimeout(() => {
            this.innerHTML = '<i class="fas fa-plus"></i>';
            this.style.background = 'var(--secondary)';
        }, 1000);
        
        console.log(`Added to cart: ${item}`);
    });
});



const slideshowImages = [
    {
        url: "img/cake-prep.jpg",
        alt: "Custom Cake Design"
    },
    {
        url: "img/frosting.jpg",
        alt: "Ingredient Selection"
    },
    {
        url: "img/prep.jpg",
        alt: "Color Customization"
    },
    {
        url: "img/cake-done.jpg",
        alt: "Finished Creation"
    }
];

function initSlideshow() {
    const slideshowTrack = document.getElementById('slideshow-track');
    const slideshowDots = document.getElementById('slideshow-dots');

    // Guard: slideshow elements only exist on the home page.
    // Exit silently on all other pages to prevent null reference errors.
    if (!slideshowTrack || !slideshowDots) return;

    slideshowTrack.innerHTML = '';
    slideshowDots.innerHTML = '';

    slideshowImages.forEach((image, index) => {
        const slide = document.createElement('div');
        slide.className = 'slideshow-slide';
        slide.innerHTML = `<img src="${image.url}" alt="${image.alt}">`;
        slideshowTrack.appendChild(slide);

        const dot = document.createElement('div');
        dot.className = `slideshow-dot ${index === 0 ? 'active' : ''}`;
        dot.addEventListener('click', () => goToSlide(index));
        slideshowDots.appendChild(dot);
    });

    startAutoSlide();
}

let currentSlide = 0;
let slideshowInterval;

function goToSlide(index) {
    currentSlide = index;
    updateSlideshow();
    resetAutoSlide();
}

function nextSlide() {
    currentSlide = (currentSlide + 1) % slideshowImages.length;
    updateSlideshow();
}

function prevSlide() {
    currentSlide = (currentSlide - 1 + slideshowImages.length) % slideshowImages.length;
    updateSlideshow();
}

function updateSlideshow() {
    const slideshowTrack = document.getElementById('slideshow-track');
    const dots = document.querySelectorAll('.slideshow-dot');
    
    slideshowTrack.style.transform = `translateX(-${currentSlide * 100}%)`;
    
    dots.forEach((dot, index) => {
        dot.classList.toggle('active', index === currentSlide);
    });
}

function startAutoSlide() {
    slideshowInterval = setInterval(nextSlide, 4000);
}

function resetAutoSlide() {
    clearInterval(slideshowInterval);
    startAutoSlide();
}

document.getElementById('next-slide')?.addEventListener('click', () => {
    nextSlide();
    resetAutoSlide();
});

document.getElementById('prev-slide')?.addEventListener('click', () => {
    prevSlide();
    resetAutoSlide();
});

const slideshowContainer = document.querySelector('.slideshow-container');
if (slideshowContainer) {
    slideshowContainer.addEventListener('mouseenter', () => {
        clearInterval(slideshowInterval);
    });
    
    slideshowContainer.addEventListener('mouseleave', () => {
        startAutoSlide();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initSlideshow();
    loadCloudFavorites();
    loadJustForYouRecommendations();
    loadDynamicStats();

    // ── Feature 2A: Auto-scroll to top on every page load ─────────────────
    // Ensures the browser never lands mid-page when navigating between pages.
    window.scrollTo(0, 0);

    window.addEventListener('scroll', () => {
        const navbar = document.querySelector('.navbar');
        if (!navbar) return; // Guard: navbar may not exist on all pages.
        if (window.scrollY > 50) {
            navbar.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.08)';
        } else {
            navbar.style.boxShadow = 'none';
        }

        // ── Feature 2B: Scroll-to-Top FAB show / hide ──────────────────────
        // The FAB element only exists on pages that include it (e.g. menu.html).
        // This guard keeps the scroll listener lightweight on all other pages.
        const fab = document.getElementById('scroll-top-fab');
        if (fab) {
            if (window.scrollY > 300) {
                fab.classList.add('fab--visible');
            } else {
                fab.classList.remove('fab--visible');
            }
        }
    });

    // ── Feature 2B: FAB click handler ─────────────────────────────────────
    const fab = document.getElementById('scroll-top-fab');
    if (fab) {
        fab.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const heroElements = document.querySelectorAll('.hero-content > *');
    heroElements.forEach((element, index) => {
        element.style.animationDelay = `${index * 0.15}s`;
    });
});

/**
 * Fetches the top 4 products (by rating) from the backend and renders
 * them into #favorites-container using the existing .item-card CSS structure.
 * Works seamlessly in both local dev and Vercel via relative API paths.
 */
async function loadCloudFavorites() {
    const container = document.getElementById('favorites-container');
    if (!container) return; // Only runs on the home page.

    // --- Skeleton loading state ---
    container.innerHTML = Array(4).fill(`
        <div class="item-card" style="opacity:0.4; pointer-events:none;">
            <div class="item-image" style="background:#e9e9e9; height:200px;"></div>
            <div class="item-content">
                <h3 style="background:#e9e9e9; height:1em; width:60%; border-radius:4px;"></h3>
                <p  style="background:#e9e9e9; height:0.8em; width:80%; border-radius:4px; margin-top:8px;"></p>
            </div>
        </div>`).join('');

    try {
        const res = await fetch('/api/products');
        if (!res.ok) throw new Error(`API error: ${res.status}`);

        const products = await res.json();

        // Filter to available products, then sort by rating desc, take top 4.
        const favorites = products
            .filter(p => p.isAvailable !== false)
            .sort((a, b) => (b.rating || 0) - (a.rating || 0))
            .slice(0, 4);

        if (favorites.length === 0) {
            container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">No products available right now. Check back soon!</p>';
            return;
        }

        // Badge labels — cycle through if more than one product.
        const badges = ['Bestseller', 'Top Rated', 'Fan Fave', 'Chef\'s Pick'];

        container.innerHTML = ''; // Clear skeleton loading state

        favorites.forEach((product, i) => {
            // Resolve image
            const imgSrc = product.image && product.image.startsWith('http')
                ? product.image
                : `/uploads/${product.image}`;

            const badge = badges[i] || '';
            const badgeHtml = badge ? `<div class="item-badge">${badge}</div>` : '';

            const hasPiece = product.sellAsPiece && product.pieceStock > 0;
            const hasWhole = product.sellAsWhole && product.wholeStock > 0;
            const hasOptions = hasPiece || hasWhole;

            let defaultVariant, defaultPrice, defaultStock;
            if (hasPiece && hasWhole) {
                defaultVariant = 'piece';
                defaultPrice = product.piecePrice;
                defaultStock = product.pieceStock;
            } else if (hasPiece) {
                defaultVariant = 'piece';
                defaultPrice = product.piecePrice;
                defaultStock = product.pieceStock;
            } else if (hasWhole) {
                defaultVariant = 'whole';
                defaultPrice = product.wholePrice;
                defaultStock = product.wholeStock;
            } else {
                defaultVariant = '';
                defaultPrice = product.price;
                defaultStock = product.stock;
            }

            const isOutOfStock = defaultStock === 0 && !hasOptions;
            const cardOpacity = isOutOfStock ? '0.6' : '1';

            const buildQtyOptions = (max) => {
                if (!max || max <= 0) return '<option value="0" disabled>Out of stock</option>';
                return Array.from({ length: Math.min(max, 20) }, (_, i) =>
                    `<option value="${i + 1}">${i + 1}</option>`
                ).join('');
            };

            const variantSelectHtml = (hasPiece && hasWhole) ? `
                <select class="variant-select" data-id="${product._id}"
                        style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:8px;font-size:13px;margin-bottom:6px;cursor:pointer;">
                    <option value="piece">🍰 Piece — Rs ${product.piecePrice}</option>
                    <option value="whole">🎂 Whole Cake — Rs ${product.wholePrice}</option>
                </select>` : '';

            const priceHtml = (hasPiece && hasWhole)
                ? `<span class="price item-price-display" data-id="${product._id}">Rs ${product.piecePrice}</span>`
                : `<span class="price">Rs ${defaultPrice}</span>`;

            const qtyHtml = hasOptions ? `
                <select class="qty-select" data-id="${product._id}"
                        style="width:64px;padding:6px 4px;border:1px solid #ddd;border-radius:8px;font-size:13px;cursor:pointer;">
                    ${buildQtyOptions(defaultStock)}
                </select>` : '';

            const btnDisabled = (isOutOfStock && !hasOptions) ? 'disabled style="background:#ccc;cursor:not-allowed;"' : '';
            const btnText = (isOutOfStock && !hasOptions) ? '<i class="fas fa-times"></i> Sold Out' : '<i class="fas fa-plus"></i> Add';

            const card = document.createElement('div');
            card.className = 'item-card';
            card.style.opacity = cardOpacity;

            card.innerHTML = `
                <div class="item-image">
                    <img src="${imgSrc}" alt="${product.name}" onerror="this.src='img/placeholder.jpg'">
                    ${badgeHtml}
                </div>
                <div class="item-content">
                    <h3>${product.name}</h3>
                    <p>${product.description}</p>
                    ${variantSelectHtml}
                    <div class="item-footer" style="margin-top:15px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        ${priceHtml}
                        <div style="display:flex;align-items:center;gap:6px;margin-left:auto;">
                            ${qtyHtml}
                            <button class="add-btn" 
                                data-id="${product._id}" 
                                data-name="${product.name}" 
                                data-image="${product.image}" 
                                data-variant="${defaultVariant}" 
                                data-price="${defaultPrice}" 
                                ${btnDisabled}>
                                ${btnText}
                            </button>
                        </div>
                    </div>
                </div>
            `;

            const variantSel = card.querySelector('.variant-select');
            const qtySelect = card.querySelector('.qty-select');
            const priceEl = card.querySelector('.item-price-display');
            const addBtn = card.querySelector('.add-btn');

            if (variantSel) {
                variantSel.addEventListener('change', () => {
                    const v = variantSel.value;
                    const newPrice = v === 'piece' ? product.piecePrice : product.wholePrice;
                    const newStock = v === 'piece' ? product.pieceStock : product.wholeStock;

                    if (priceEl) priceEl.textContent = `Rs ${newPrice}`;
                    addBtn.dataset.price = newPrice;
                    addBtn.dataset.variant = v;

                    if (qtySelect) {
                        const prevQty = qtySelect.value;
                        qtySelect.innerHTML = buildQtyOptions(newStock);
                        if (prevQty <= newStock) qtySelect.value = prevQty;
                    }
                });
            }

            addBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (addBtn.disabled) return;

                const qty = qtySelect ? parseInt(qtySelect.value, 10) : 1;
                const price = addBtn.dataset.price;
                const variant = addBtn.dataset.variant;
                const label = variant === 'piece' ? ' (Piece)' : variant === 'whole' ? ' (Whole)' : '';

                if (window.cartSystem) {
                    window.cartSystem.addItem({
                        id: product._id,
                        name: product.name + label,
                        image: product.image,
                        price: `Rs ${price}`,
                        quantity: qty,
                        variant: variant
                    });
                } else {
                    // Fallback to older cart notification logic if cartSystem isn't ready
                    const item = addBtn.getAttribute('data-name');
                    const cartCountElement = document.querySelector('.cart-count');
                    const toast = document.getElementById('toast');
                    
                    if (cartCountElement) {
                        let count = parseInt(cartCountElement.textContent) || 0;
                        cartCountElement.textContent = count + qty;
                    }
                    if (toast) {
                        toast.classList.add('show');
                        setTimeout(() => toast.classList.remove('show'), 2000);
                    }
                    
                    addBtn.innerHTML = '<i class="fas fa-check"></i>';
                    addBtn.style.background = 'var(--primary)';
                    setTimeout(() => {
                        addBtn.innerHTML = '<i class="fas fa-plus"></i> Add';
                        addBtn.style.background = 'var(--secondary)';
                    }, 1000);
                }
            });

            container.appendChild(card);
        });

    } catch (err) {
        console.error('Cloud Favorites: failed to load products:', err);
        container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">Could not load products. Please refresh the page.</p>';
    }
}

// ─── DYNAMIC HOMEPAGE CUSTOMER STATISTICS ───────────────────────────────────

async function loadDynamicStats() {
    const ratingEl   = document.getElementById('stat-rating');
    const ordersEl   = document.getElementById('stat-orders');
    const customersEl = document.getElementById('stat-customers');
    const happyEl    = document.getElementById('stat-happy-customers');

    if (!ratingEl && !ordersEl && !customersEl && !happyEl) return;

    try {
        const res = await fetch('/api/stats/homepage');
        if (!res.ok) return;
        const data = await res.json();
        if (!data.success) return;

        if (ratingEl) {
            animateValue(ratingEl, 0, data.averageRating || 4.9, 1000, 1);
        }
        if (ordersEl) {
            animateValue(ordersEl, 0, data.totalOrders || 0, 1200, 0);
        }
        if (customersEl) {
            animateValue(customersEl, 0, data.totalCustomers || 0, 1200, 0);
        }
        if (happyEl) {
            animateValue(happyEl, 0, data.happyCustomers || 0, 1200, 0);
        }
    } catch (err) {
        console.error('Failed to load dynamic statistics:', err);
    }
}

function animateValue(element, start, end, duration, decimals = 0) {
    if (!element) return;
    if (end === 0) {
        element.textContent = '0';
        return;
    }
    const startTime = performance.now();
    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Smooth ease-out quad
        const ease = 1 - (1 - progress) * (1 - progress);
        const current = start + (end - start) * ease;
        element.textContent = decimals > 0 ? current.toFixed(decimals) : Math.floor(current).toString();
        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            element.textContent = decimals > 0 ? end.toFixed(decimals) : end.toString();
        }
    }
    requestAnimationFrame(update);
}

// ─── PERSONALIZED "JUST FOR YOU" PRODUCT RECOMMENDATIONS ────────────────────

async function loadJustForYouRecommendations() {
    const container = document.getElementById('just-for-you-container');
    if (!container) return; // Only runs on homepage

    container.innerHTML = Array(4).fill(`
        <div class="item-card" style="opacity:0.4; pointer-events:none;">
            <div class="item-image" style="background:#e9e9e9; height:200px;"></div>
            <div class="item-content">
                <h3 style="background:#e9e9e9; height:1em; width:60%; border-radius:4px;"></h3>
                <p  style="background:#e9e9e9; height:0.8em; width:80%; border-radius:4px; margin-top:8px;"></p>
            </div>
        </div>`).join('');

    try {
        const token = localStorage.getItem('cloudbakes_token');
        const viewedIds = JSON.parse(localStorage.getItem('cloudbake_viewed_products') || '[]');

        const queryParams = new URLSearchParams();
        if (viewedIds.length > 0) {
            queryParams.set('viewedIds', viewedIds.slice(0, 10).join(','));
        }

        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`/api/products/recommendations/personalized?${queryParams.toString()}`, { headers });
        if (!res.ok) throw new Error('API error fetching recommendations');
        const data = await res.json();

        const recommendations = data.recommendations || [];
        if (recommendations.length === 0) {
            container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">Explore our delicious menu to see tailored recommendations!</p>';
            return;
        }

        // Update tag or subtitle if personalized for this user
        const tagEl      = document.getElementById('jfy-tag');
        const subtitleEl = document.getElementById('jfy-subtitle');
        if (data.personalized) {
            if (tagEl) tagEl.textContent = '✨ Tailored Just For You';
            if (subtitleEl && data.topCategory) {
                subtitleEl.textContent = `Picks inspired by your taste for ${data.topCategory} and previous orders`;
            }
        }

        container.innerHTML = '';

        recommendations.forEach(product => {
            const imgSrc = product.image && product.image.startsWith('http')
                ? product.image
                : `/uploads/${product.image}`;

            const hasPiece = product.sellAsPiece && product.pieceStock > 0;
            const hasWhole = product.sellAsWhole && product.wholeStock > 0;
            const hasOptions = hasPiece || hasWhole;

            let defaultVariant = '', defaultPrice = product.price, defaultStock = product.stock;
            if (hasPiece && hasWhole) {
                defaultVariant = 'piece';
                defaultPrice   = product.piecePrice;
                defaultStock   = product.pieceStock;
            } else if (hasPiece) {
                defaultVariant = 'piece';
                defaultPrice   = product.piecePrice;
                defaultStock   = product.pieceStock;
            } else if (hasWhole) {
                defaultVariant = 'whole';
                defaultPrice   = product.wholePrice;
                defaultStock   = product.wholeStock;
            }

            const isOutOfStock = defaultStock === 0 && !hasOptions;
            const cardOpacity  = isOutOfStock ? '0.6' : '1';

            const card = document.createElement('div');
            card.className = 'item-card';
            card.style.opacity = cardOpacity;

            const badgeText  = product.affinityTag || 'Recommended';
            const reasonText = product.recommendationReason || 'Popular bakery treat';

            card.innerHTML = `
                <div class="item-image">
                    <img src="${imgSrc}" alt="${product.name}" onerror="this.src='img/donuts.jpg'">
                    <div class="item-badge" style="background:#5C2D91;">${badgeText}</div>
                </div>
                <div class="item-content">
                    <div style="font-size:11px;font-weight:600;color:#5C2D91;margin-bottom:6px;display:flex;align-items:center;gap:4px;">
                        <i class="fas fa-sparkles"></i> ${reasonText}
                    </div>
                    <h3>${product.name}</h3>
                    <p>${product.description}</p>
                    <div style="display:flex;align-items:center;gap:6px;margin:8px 0 12px;font-size:13px;color:#ffb703;">
                        <i class="fas fa-star"></i>
                        <span style="font-weight:700;color:#2c3e50;">${(product.rating || 4.5).toFixed(1)}</span>
                        <span style="color:#888;font-size:12px;">(${product.numReviews || 0} reviews)</span>
                    </div>
                    <div class="item-footer" style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;">
                        <span class="price">Rs ${defaultPrice}</span>
                        <button class="add-btn jfy-add-btn"
                                data-id="${product._id}"
                                data-name="${product.name}"
                                data-price="${defaultPrice}"
                                data-variant="${defaultVariant}"
                                data-image="${imgSrc}"
                                ${isOutOfStock ? 'disabled style="background:#ccc;cursor:not-allowed;"' : ''}>
                            ${isOutOfStock ? '<i class="fas fa-times"></i> Sold Out' : '<i class="fas fa-plus"></i> Add'}
                        </button>
                    </div>
                </div>
            `;

            // Track viewed item when interacted
            card.addEventListener('click', () => {
                trackProductView(product._id);
            });

            // Wire up Add-to-cart button
            const addBtn = card.querySelector('.jfy-add-btn');
            if (addBtn && !isOutOfStock) {
                addBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    trackProductView(product._id);

                    if (window.cartSystem) {
                        window.cartSystem.addItem({
                            id: product._id,
                            name: product.name + (defaultVariant ? ` (${defaultVariant})` : ''),
                            image: imgSrc,
                            price: `Rs ${defaultPrice}`,
                            quantity: 1,
                            variant: defaultVariant
                        });
                    }

                    addBtn.innerHTML = '<i class="fas fa-check"></i>';
                    addBtn.style.background = '#2ed573';
                    setTimeout(() => {
                        addBtn.innerHTML = '<i class="fas fa-plus"></i> Add';
                        addBtn.style.background = 'var(--secondary)';
                    }, 1200);
                });
            }

            container.appendChild(card);
        });

    } catch (err) {
        console.error('Failed to load Just For You recommendations:', err);
        container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">Could not load recommendations at this time.</p>';
    }
}

function trackProductView(productId) {
    if (!productId) return;
    try {
        let viewed = JSON.parse(localStorage.getItem('cloudbake_viewed_products') || '[]');
        viewed = viewed.filter(id => id !== productId.toString());
        viewed.unshift(productId.toString());
        localStorage.setItem('cloudbake_viewed_products', JSON.stringify(viewed.slice(0, 10)));
    } catch (e) {}
}



document.addEventListener('DOMContentLoaded', function() {
    const isLoggedIn = localStorage.getItem('isLoggedIn');
    const userData = JSON.parse(localStorage.getItem('cloudbakeUser'));
    
    if (isLoggedIn && userData) {
        updateUIForLoggedInUser(userData);
    }
});

function updateUIForLoggedInUser(user) {
    const navIcons = document.querySelector('.nav-icons');
    if (navIcons) {
        const userMenu = document.createElement('div');
        userMenu.className = 'user-menu';
        userMenu.innerHTML = `
            <button class="user-btn">
                <i class="fas fa-user"></i>
                <span>${user.name.split(' ')[0]}</span>
                <i class="fas fa-chevron-down"></i>
            </button>
            <div class="user-dropdown">
                <a href="account.html" class="dropdown-item">
                    <i class="fas fa-user-circle"></i> My Account
                </a>
                <a href="loyalty.html" class="dropdown-item">
                    <i class="fas fa-crown"></i> Loyalty (${user.points} pts)
                </a>
                ${user.role === 'wholesale' ? `
                <a href="wholesale.html" class="dropdown-item">
                    <i class="fas fa-store"></i> Wholesale Portal
                </a>
                ` : ''}
                <hr>
                <a href="#" class="dropdown-item logout-btn">
                    <i class="fas fa-sign-out-alt"></i> Logout
                </a>
            </div>
        `;
        
        const cartBtn = document.querySelector('.cart-btn');
        navIcons.insertBefore(userMenu, cartBtn);
        
        const logoutBtn = userMenu.querySelector('.logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', function(e) {
                e.preventDefault();
                localStorage.removeItem('isLoggedIn');
                localStorage.removeItem('cloudbakeUser');
                location.reload();
            });
        }
        
        const userBtn = userMenu.querySelector('.user-btn');
        const dropdown = userMenu.querySelector('.user-dropdown');
        
        userBtn.addEventListener('click', function() {
            dropdown.classList.toggle('show');
        });
        
        document.addEventListener('click', function(e) {
            if (!userMenu.contains(e.target)) {
                dropdown.classList.remove('show');
            }
        });
    }
    
    const userMenuStyle = document.createElement('style');
    userMenuStyle.textContent = `
        .user-menu {
            position: relative;
            margin-right: 1rem;
        }
        
        .user-btn {
            background: linear-gradient(135deg, #ffafbd 0%, #ffc3a0 100%);
            color: white;
            border: none;
            padding: 0.5rem 1rem;
            border-radius: 50px;
            display: flex;
            align-items: center;
            gap: 0.5rem;
            cursor: pointer;
            font-weight: 500;
            transition: all 0.3s ease;
        }
        
        .user-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 5px 15px rgba(255, 175, 189, 0.3);
        }
        
        .user-dropdown {
            position: absolute;
            top: 100%;
            right: 0;
            background: white;
            border-radius: 10px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            min-width: 200px;
            padding: 0.5rem 0;
            opacity: 0;
            visibility: hidden;
            transform: translateY(-10px);
            transition: all 0.3s ease;
            z-index: 1000;
        }
        
        .user-dropdown.show {
            opacity: 1;
            visibility: visible;
            transform: translateY(5px);
        }
        
        .dropdown-item {
            display: flex;
            align-items: center;
            gap: 0.8rem;
            padding: 0.8rem 1.5rem;
            color: #333;
            text-decoration: none;
            transition: all 0.3s ease;
        }
        
        .dropdown-item:hover {
            background: #f8f9fa;
            color: #ff6b6b;
        }
        
        .dropdown-item i {
            width: 20px;
            text-align: center;
        }
        
        .user-dropdown hr {
            margin: 0.5rem 0;
            border: none;
            border-top: 1px solid #eee;
        }
        
        .logout-btn {
            color: #ff4757 !important;
        }
    `;
    document.head.appendChild(userMenuStyle);
}