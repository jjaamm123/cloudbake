const hamburger = document.getElementById('hamburger');
const navMenu = document.querySelector('.nav-menu');

if (hamburger && navMenu && !hamburger.dataset.authNavBound) {
    hamburger.dataset.authNavBound = 'true';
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
}

document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        const targetId = this.getAttribute('href');
        if (!targetId || targetId === '#') return;
        const targetElement = document.querySelector(targetId);
        if (targetElement) {
            e.preventDefault();
            window.scrollTo({
                top: targetElement.offsetTop - 80,
                behavior: 'smooth'
            });
            
            hamburger?.classList.remove('active');
            navMenu?.classList.remove('active');
        }
    });
});

function resolveProductImage(imagePath) {
    if (!imagePath) return 'img/donuts.jpg';
    if (imagePath.startsWith('http') || imagePath.startsWith('/') || imagePath.startsWith('img/')) {
        return imagePath;
    }
    return `/uploads/${imagePath}`;
}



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
    loadHomepageReviews();

    window.scrollTo(0, 0);

    window.addEventListener('scroll', () => {
        const navbar = document.querySelector('.navbar');
        if (!navbar) return; // Guard: navbar may not exist on all pages.
        if (window.scrollY > 50) {
            navbar.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.08)';
        } else {
            navbar.style.boxShadow = 'none';
        }

        const fab = document.getElementById('scroll-top-fab');
        if (fab) {
            if (window.scrollY > 300) {
                fab.classList.add('fab--visible');
            } else {
                fab.classList.remove('fab--visible');
            }
        }
    });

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

        // Filter to available products, prioritizing items with real reviews, specials, then catalog order
        const favorites = products
            .filter(p => p.isAvailable !== false)
            .sort((a, b) => {
                const aScore = (a.numReviews > 0 ? a.rating : 0) * 10 + (a.numReviews || 0) * 2 + (a.isSpecial ? 5 : 0);
                const bScore = (b.numReviews > 0 ? b.rating : 0) * 10 + (b.numReviews || 0) * 2 + (b.isSpecial ? 5 : 0);
                return bScore - aScore;
            })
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
            const imgSrc = resolveProductImage(product.image);

            const badge = badges[i] || '';
            const badgeHtml = badge ? `<div class="item-badge">${badge}</div>` : '';

            const hasPiece = product.sellAsPiece && product.pieceStock > 0;
            const hasWhole = product.sellAsWhole && product.wholeStock > 0;
            const hasOptions = hasPiece || hasWhole;
            const wholeWeight = Number(product.wholeWeight) > 0 ? Number(product.wholeWeight) : 0;
            const wholeWeightLabel = wholeWeight > 0 ? ` (${wholeWeight}g)` : '';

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
                        data-whole-weight="${wholeWeight}"
                        style="width:100%;height:36px;padding:6px 8px;border:1px solid #ddd;border-radius:8px;font-size:13px;cursor:pointer;">
                    <option value="piece">🍰 Piece — Rs ${product.piecePrice}</option>
                    <option value="whole">🎂 Whole Cake${wholeWeightLabel} — Rs ${product.wholePrice}</option>
                </select>` : '';

            const wholeOptionBadgeHtml = (!hasPiece && hasWhole)
                ? `<span class="whole-option-badge">🎂 Whole Cake${wholeWeightLabel}</span>`
                : '';

            const priceHtml = (hasPiece && hasWhole)
                ? `<span class="price item-price-display" data-id="${product._id}">Rs ${product.piecePrice}</span>`
                : `<span class="price">Rs ${defaultPrice}</span>`;

            const qtyHtml = hasOptions ? `
                <select class="qty-select" data-id="${product._id}"
                        style="width:58px;height:38px;padding:6px 4px;border:1px solid #ddd;border-radius:8px;font-size:13px;cursor:pointer;">
                    ${buildQtyOptions(defaultStock)}
                </select>` : '';

            const btnDisabled = (isOutOfStock && !hasOptions) ? 'disabled style="background:#ccc;cursor:not-allowed;"' : '';
            const btnText = (isOutOfStock && !hasOptions) ? '<i class="fas fa-times"></i> Sold Out' : '<i class="fas fa-plus"></i> Add';

            const card = document.createElement('div');
            card.className = 'item-card';
            card.style.opacity = cardOpacity;

            card.innerHTML = `
                <div class="item-image">
                    <img src="${imgSrc}" alt="${product.name}" onerror="this.src='img/donuts.jpg'">
                    ${badgeHtml}
                </div>
                <div class="item-content">
                    <h3>${product.name}</h3>
                    <p>${product.description}</p>
                    ${(variantSelectHtml || wholeOptionBadgeHtml) ? `<div class="item-option-slot">${variantSelectHtml || wholeOptionBadgeHtml}</div>` : '<div class="item-option-slot"></div>'}
                    <div class="item-footer">
                        ${priceHtml}
                        <div style="display:flex;align-items:center;gap:6px;margin-left:auto;">
                            ${qtyHtml}
                            <button class="add-btn" 
                                data-id="${product._id}" 
                                data-name="${product.name}" 
                                data-image="${product.image}" 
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
                        variant: variant,
                        weight: variant === 'whole' ? wholeWeight : 0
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

// Dynamic homepage customer statistics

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
            animateValue(ratingEl, 0, data.averageRating ?? 0, 1000, 1);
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

// Personalized "Just For You" product recommendations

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
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch('/api/products/recommendations/personalized?limit=6', { headers });
        if (!res.ok) throw new Error('API error fetching recommendations');
        const data = await res.json();

        const recommendations = data.recommendations || [];
        if (recommendations.length === 0) {
            container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">Explore our delicious menu to see tailored recommendations!</p>';
            return;
        }

        // Update tag and subtitle dynamically based on first-time vs repeat customer
        const tagEl      = document.getElementById('jfy-tag');
        const subtitleEl = document.getElementById('jfy-subtitle');
        if (data.personalized && data.orderCount > 0) {
            if (tagEl) {
                tagEl.textContent = `Tailored From ${data.orderCount} Past Order${data.orderCount === 1 ? '' : 's'}`;
            }
            if (subtitleEl) {
                subtitleEl.textContent = data.topCategory
                    ? `Recommended from your order history and favorite category: ${data.topCategory}`
                    : 'Recommended from your past CloudBake orders';
            }
        } else {
            if (tagEl) tagEl.textContent = 'Best Sellers';
            if (subtitleEl) subtitleEl.textContent = 'First time here? Start with our most-ordered customer favorites';
        }

        container.innerHTML = '';

        recommendations.forEach(product => {
            const imgSrc = resolveProductImage(product.image);

            const hasPiece = product.sellAsPiece && product.pieceStock > 0;
            const hasWhole = product.sellAsWhole && product.wholeStock > 0;
            const hasOptions = hasPiece || hasWhole;
            const wholeWeight = Number(product.wholeWeight) > 0 ? Number(product.wholeWeight) : 0;
            const wholeWeightLabel = wholeWeight > 0 ? ` (${wholeWeight}g)` : '';

            const defaultVariant = product.defaultVariant !== undefined
                ? product.defaultVariant
                : (hasPiece ? 'piece' : hasWhole ? 'whole' : '');
            const defaultPrice = product.defaultPrice !== undefined
                ? product.defaultPrice
                : (defaultVariant === 'piece' ? product.piecePrice : defaultVariant === 'whole' ? product.wholePrice : product.price);
            const defaultStock = defaultVariant === 'piece' ? product.pieceStock : defaultVariant === 'whole' ? product.wholeStock : product.stock;

            const isOutOfStock = defaultStock === 0 && !hasOptions;
            const cardOpacity  = isOutOfStock ? '0.6' : '1';
            const wholeWeightBadge = (defaultVariant === 'whole')
                ? `<div class="item-option-slot"><span class="whole-option-badge">🎂 Whole Cake${wholeWeightLabel}</span></div>`
                : '';

            const card = document.createElement('div');
            card.className = 'item-card';
            card.style.opacity = cardOpacity;

            const badgeText  = product.affinityTag || 'Recommended';
            const reasonText = product.recommendationReason || 'Popular bakery treat';

            const reviewCount = product.numReviews || 0;
            const ratingHtml = reviewCount > 0
                ? `<div style="display:flex;align-items:center;gap:6px;margin:8px 0 12px;font-size:13px;color:#ffb703;">
                        <i class="fas fa-star"></i>
                        <span style="font-weight:700;color:#2c3e50;">${Number(product.rating).toFixed(1)}</span>
                        <span style="color:#888;font-size:12px;">(${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'})</span>
                   </div>`
                : `<div style="display:flex;align-items:center;gap:6px;margin:8px 0 12px;font-size:12px;color:#888;">
                        <i class="far fa-star" style="color:#d1d5db;"></i>
                        <span>No ratings yet</span>
                   </div>`;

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
                    ${ratingHtml}
                    ${wholeWeightBadge}
                    <div class="item-footer">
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

            const addBtn = card.querySelector('.jfy-add-btn');
            if (addBtn && !isOutOfStock) {
                addBtn.addEventListener('click', (e) => {
                    e.stopPropagation();

                    if (window.cartSystem) {
                        window.cartSystem.addItem({
                            id: product._id,
                            name: product.name + (defaultVariant ? ` (${defaultVariant})` : ''),
                            image: imgSrc,
                            price: `Rs ${defaultPrice}`,
                            quantity: 1,
                            variant: defaultVariant,
                            weight: defaultVariant === 'whole' ? wholeWeight : 0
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

function renderStarIcons(rating) {
    const r = Math.round((rating || 0) * 2) / 2;
    let html = '';
    for (let i = 1; i <= 5; i++) {
        if (r >= i) html += '<i class="fas fa-star"></i>';
        else if (r >= i - 0.5) html += '<i class="fas fa-star-half-alt"></i>';
        else html += '<i class="far fa-star"></i>';
    }
    return html;
}

async function loadHomepageReviews() {
    const container = document.getElementById('homepage-reviews-container');
    if (!container) return;

    container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">Loading verified customer reviews...</p>';

    try {
        const res = await fetch('/api/products/reviews/recent');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const reviews = (data.reviews || []).slice(0, 3);

        if (reviews.length === 0) {
            container.innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:30px;background:#fff;border-radius:16px;box-shadow:var(--shadow);">
                    <p style="margin-bottom:12px;color:#666;">No verified customer reviews yet. Order from our menu and share your feedback!</p>
                    <a href="menu.html" class="btn btn-primary"><i class="fas fa-utensils"></i> Browse Menu</a>
                </div>`;
            return;
        }

        container.innerHTML = '';
        reviews.forEach(rev => {
            const dateStr = rev.createdAt
                ? new Date(rev.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                : '';
            const productName = rev.product?.name ? ` on ${rev.product.name}` : '';
            const commentText = rev.comment
                ? `"${rev.comment}"`
                : `Rated ${rev.rating}/5${productName}.`;

            const card = document.createElement('div');
            card.className = 'review-card';
            card.innerHTML = `
                <div class="review-header">
                    <img src="img/icon.jpg" alt="${rev.userName || 'Customer'}">
                    <div>
                        <h4>${rev.userName || 'Verified Customer'}</h4>
                        <div class="stars">${renderStarIcons(rev.rating)}</div>
                    </div>
                </div>
                <p class="review-text">${commentText}</p>
                <span class="review-date">${rev.product?.name ? `${rev.product.name} · ` : ''}${dateStr}</span>
            `;
            container.appendChild(card);
        });
    } catch (err) {
        console.error('Failed to load homepage reviews:', err);
        container.innerHTML = '<p style="text-align:center;color:#888;grid-column:1/-1;">Could not load customer reviews right now.</p>';
    }
}