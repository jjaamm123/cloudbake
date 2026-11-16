class CheckoutManager {
    constructor() {
        this.cart                  = this.loadCart();
        this.token                 = localStorage.getItem('cloudbakes_token');
        this.selectedPaymentMethod = 'COD';
        this.finalTotal            = 0;
        this.promoCode             = '';
        this.promoDiscount         = 0;
        this.initCheckout();
    }

    loadCart() {
        try {
            const saved = localStorage.getItem('cloudbakes_cart');
            return saved ? JSON.parse(saved) : [];
        } catch (e) { return []; }
    }

    async initCheckout() {
        if (!this.token) {
            alert('Please login to access checkout page');
            window.location.href = 'login.html';
            return;
        }
        if (this.cart.length === 0) {
            alert('Your cart is empty');
            window.location.href = 'menu.html';
            return;
        }

        this.prefillContactInfo();
        this.setupEventListeners();
        this.loadOrderSummary();
        this.calculateTotals();
        await this.renderCheckoutRecommendations();
    }

    async prefillContactInfo() {
        const userData = this.safeParseJSON(localStorage.getItem('cloudbakes_user'))
                      || this.safeParseJSON(localStorage.getItem('cloudbakeUser'))
                      || {};

        const nameEl    = document.getElementById('contact-name');
        const emailEl   = document.getElementById('contact-email');
        const phoneEl   = document.getElementById('contact-phone');
        const streetEl  = document.getElementById('addr-street');
        const cityEl    = document.getElementById('addr-city');
        const zipEl     = document.getElementById('addr-zip');
        const countryEl = document.getElementById('addr-country');

        // Autofill from cached localStorage first
        if (nameEl && !nameEl.value)     nameEl.value  = userData.name  || '';
        if (emailEl && !emailEl.value)   emailEl.value = userData.email || '';
        if (phoneEl && !phoneEl.value)   phoneEl.value = userData.phone || userData.businessPhone || '';
        if (streetEl && !streetEl.value) streetEl.value = userData.address || '';
        if (cityEl && !cityEl.value)     cityEl.value  = userData.city || 'Kathmandu';
        if (zipEl && !zipEl.value)       zipEl.value   = userData.postalCode || '44600';
        if (countryEl && !countryEl.value) countryEl.value = 'Nepal';

        // Fetch fresh profile from backend to get saved address or details from previous orders
        try {
            const res = await fetch('/api/auth/profile', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            if (res.ok) {
                const profile = await res.json();
                if (nameEl && (!nameEl.value || nameEl.value === '')) {
                    nameEl.value = profile.name || '';
                }
                if (emailEl && (!emailEl.value || emailEl.value === '')) {
                    emailEl.value = profile.email || '';
                }
                if (phoneEl && (!phoneEl.value || phoneEl.value === '')) {
                    phoneEl.value = profile.phone || profile.businessPhone || '';
                }
                if (streetEl && (!streetEl.value || streetEl.value === '')) {
                    streetEl.value = profile.address || '';
                }
                if (cityEl && (!cityEl.value || cityEl.value === '')) {
                    cityEl.value = profile.city || 'Kathmandu';
                }
                if (zipEl && (!zipEl.value || zipEl.value === '')) {
                    zipEl.value = profile.postalCode || '44600';
                }

                // Update localStorage with fresh profile info
                const merged = { ...userData, ...profile };
                localStorage.setItem('cloudbakes_user', JSON.stringify(merged));
            }
        } catch (e) {
            console.warn('Could not refresh profile for autofill:', e);
        }
    }

    setupEventListeners() {
        document.querySelectorAll('.payment-option').forEach(option => {
            option.addEventListener('click', () => {
                document.querySelectorAll('.payment-option').forEach(o => o.classList.remove('active'));
                option.classList.add('active');
                this.selectedPaymentMethod = option.dataset.method;

                const hintEl = document.getElementById('khalti-test-hint');
                if (hintEl) {
                    hintEl.style.display = this.selectedPaymentMethod === 'Khalti' ? 'block' : 'none';
                }
            });
        });

        document.getElementById('place-order-btn')
            ?.addEventListener('click', () => this.placeOrder());

        document.getElementById('apply-promo-btn')
            ?.addEventListener('click', () => this.applyPromoCode());
    }

    loadOrderSummary() {
        const container = document.getElementById('checkout-items');
        if (!container) return;
        container.innerHTML = '';

        this.cart.forEach(item => {
            const price = this.parsePrice(item.price);
            const el    = document.createElement('div');
            el.className = 'checkout-item';
            el.innerHTML = `
                <div class="checkout-item-image">
                    <img src="${item.image}" alt="${item.name}"
                         onerror="this.src='img/donut-1-svgrepo-com.svg'">
                </div>
                <div class="checkout-item-details">
                    <div class="checkout-item-name">${item.name}</div>
                    <div class="checkout-item-price">NPR ${price.toFixed(0)}</div>
                    <div class="checkout-item-quantity">Quantity: ${item.quantity}</div>
                </div>
            `;
            container.appendChild(el);
        });
    }

    async getCheckoutRecommendations() {
        try {
            const res = await fetch('/api/products');
            if (!res.ok) return [];
            const products = await res.json();
            if (!products || products.length === 0) return [];

            const cartNames = new Set(this.cart.map(i => i.name.toLowerCase().trim()));
            const cartIds   = new Set(this.cart.map(i => i.id));

            // Categories in checkout cart
            const cartCategories = new Set();
            for (const cartItem of this.cart) {
                const matched = products.find(p => 
                    p._id === cartItem.id || 
                    p.name.toLowerCase().trim() === cartItem.name.toLowerCase().trim()
                );
                if (matched) cartCategories.add(matched.category);
            }

            // Exclude already added and unavailable
            const candidateProducts = products.filter(p => {
                if (p.isAvailable === false) return false;
                if (cartNames.has(p.name.toLowerCase().trim())) return false;
                if (cartIds.has(p._id)) return false;
                return true;
            });

            // Complementary category pairings
            const complementaryMap = {
                'Cakes': ['Pastries', 'Donuts', 'Seasonal'],
                'Pastries': ['Cakes', 'Donuts', 'Breads'],
                'Donuts': ['Pastries', 'Breads', 'Cakes'],
                'Breads': ['Pastries', 'Cakes', 'Seasonal'],
                'Seasonal': ['Cakes', 'Pastries']
            };

            const scored = candidateProducts.map(p => {
                let score = (p.rating || 4.5) * 2;
                if (p.isSpecial) score += 3;

                if (cartCategories.has(p.category)) score += 5;
                for (const cat of cartCategories) {
                    if ((complementaryMap[cat] || []).includes(p.category)) {
                        score += 3;
                    }
                }
                return { product: p, score };
            });

            scored.sort((a, b) => b.score - a.score);

            return scored.slice(0, 5).map(item => {
                const p = item.product;
                let displayPrice = `Rs ${p.price || 0}`;
                if (p.sellAsPiece && p.piecePrice) displayPrice = `Rs ${p.piecePrice}`;
                else if (p.sellAsWhole && p.wholePrice) displayPrice = `Rs ${p.wholePrice}`;

                let tag = '';
                if (p.isSpecial) tag = 'Chef Special';
                else if (cartCategories.has(p.category)) tag = 'Pairs Well';
                else if (p.rating >= 4.8) tag = 'Popular';
                else tag = p.category || 'Treat';

                return {
                    id:    p._id,
                    name:  p.name,
                    price: displayPrice,
                    image: p.image || 'img/donut-1-svgrepo-com.svg',
                    tag:   tag
                };
            });
        } catch (e) {
            console.error('Error fetching checkout recommendations:', e);
            return [];
        }
    }

    async renderCheckoutRecommendations() {
        this._checkoutRecSeq = (this._checkoutRecSeq || 0) + 1;
        const currentSeq = this._checkoutRecSeq;

        document.querySelectorAll('#checkout-recommendations, .checkout-rec-section').forEach(el => el.remove());

        const recs = await this.getCheckoutRecommendations();
        if (currentSeq !== this._checkoutRecSeq) return;

        document.querySelectorAll('#checkout-recommendations, .checkout-rec-section').forEach(el => el.remove());

        if (!recs || recs.length === 0) return;

        const orderTotals = document.querySelector('.order-totals');
        if (!orderTotals) return;

        const wrapper = document.createElement('div');
        wrapper.id        = 'checkout-recommendations';
        wrapper.className = 'checkout-rec-section';
        wrapper.innerHTML = `
            <div class="checkout-rec-header">
                <i class="fas fa-fire-alt"></i>
                <span>Complete your order</span>
                <span class="checkout-rec-sub">Strictly selected from our bakery menu</span>
            </div>
            <div class="checkout-rec-list">
                ${recs.map(item => `
                    <div class="checkout-rec-item" data-rec-id="${item.id}">
                        <div class="checkout-rec-img-wrap">
                            <img src="${item.image}" alt="${item.name}"
                                 onerror="this.src='img/donut-1-svgrepo-com.svg'">
                            ${item.tag ? `<span class="checkout-rec-tag">${item.tag}</span>` : ''}
                        </div>
                        <div class="checkout-rec-info">
                            <p class="checkout-rec-name">${item.name}</p>
                            <p class="checkout-rec-price">${item.price}</p>
                        </div>
                        <button class="checkout-rec-add"
                                data-rec-id="${item.id}"
                                data-rec-name="${item.name}"
                                data-rec-price="${item.price}"
                                data-rec-image="${item.image}">
                            <i class="fas fa-plus"></i> Add
                        </button>
                    </div>
                `).join('')}
            </div>`;

        orderTotals.parentNode.insertBefore(wrapper, orderTotals);

        wrapper.querySelectorAll('.checkout-rec-add').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const b = e.currentTarget;
                this.addToCart({
                    id: b.dataset.recId, name: b.dataset.recName,
                    price: b.dataset.recPrice, image: b.dataset.recImage, quantity: 1
                });
                b.disabled  = true;
                b.innerHTML = '<i class="fas fa-check"></i> Added';
                b.classList.add('added');
                if (window.cartSystem) {
                    window.cartSystem.cart = this.cart;
                    window.cartSystem.saveCart();
                    window.cartSystem.updateCartCount();
                }
                this.loadOrderSummary();
                this.calculateTotals();
                this.showToast(`${b.dataset.recName} added!`);
            });
        });
    }

    addToCart(newItem) {
        const existing = this.cart.find(i => i.id === newItem.id || i.name === newItem.name);
        if (existing) { existing.quantity += 1; }
        else          { this.cart.push(newItem); }
        try { localStorage.setItem('cloudbakes_cart', JSON.stringify(this.cart)); }
        catch (e) { console.error(e); }
    }

    parsePrice(rawPrice) {
        if (typeof rawPrice === 'number') return rawPrice;
        const clean = String(rawPrice).replace(/[^0-9.]/g, '');
        return parseFloat(clean) || 0;
    }

    calculateTotals() {
        const subtotal = this.cart.reduce((total, item) =>
            total + (this.parsePrice(item.price) * item.quantity), 0);

        const deliveryFee = 100;
        const tax         = subtotal * 0.13;
        let   total       = subtotal + deliveryFee + tax;

        // Apply promo discount
        let discountAmount = 0;
        if (this.promoDiscount > 0) {
            discountAmount = Math.round(total * (this.promoDiscount / 100));
            total -= discountAmount;
        }

        this.finalTotal = Math.round(total);

        document.getElementById('checkout-subtotal').textContent = `NPR ${Math.round(subtotal)}`;
        document.getElementById('checkout-delivery').textContent = `NPR ${deliveryFee}`;
        document.getElementById('checkout-tax').textContent      = `NPR ${Math.round(tax)}`;
        document.getElementById('checkout-total').textContent    = `NPR ${this.finalTotal}`;

        // Update discount row visibility
        const discountRow = document.getElementById('discount-row');
        if (discountRow) {
            if (this.promoDiscount > 0) {
                discountRow.style.display = 'flex';
                document.getElementById('discount-percent').textContent  = this.promoDiscount;
                document.getElementById('checkout-discount').textContent = `- NPR ${discountAmount}`;
            } else {
                discountRow.style.display = 'none';
            }
        }
    }

    async applyPromoCode() {
        const input   = document.getElementById('promo-input');
        const msgEl   = document.getElementById('promo-message');
        const code    = input?.value?.trim();

        if (!code) {
            this.showPromoMessage('Please enter a promo code', 'error');
            return;
        }

        const subtotal = this.cart.reduce((t, item) =>
            t + (this.parsePrice(item.price) * item.quantity), 0);

        try {
            const res  = await fetch(`/api/promos/validate/${encodeURIComponent(code)}?cartTotal=${subtotal}`);
            const data = await res.json();

            if (data.valid) {
                this.promoCode     = data.code;
                this.promoDiscount = data.discountPercentage;
                this.calculateTotals();
                this.showPromoMessage(data.message, 'success');
                this.showToast(`Promo applied! ${data.discountPercentage}% off`);

                if (input) input.disabled = true;
                const applyBtn = document.getElementById('apply-promo-btn');
                if (applyBtn) {
                    applyBtn.textContent = 'Applied ✓';
                    applyBtn.disabled = true;
                    applyBtn.style.background = '#2ecc71';
                }
            } else {
                this.promoCode     = '';
                this.promoDiscount = 0;
                this.calculateTotals();
                this.showPromoMessage(data.message, 'error');
            }
        } catch (err) {
            console.error('Promo validation error:', err);
            this.showPromoMessage('Could not validate promo code', 'error');
        }
    }

    showPromoMessage(text, type) {
        const el = document.getElementById('promo-message');
        if (!el) return;
        el.textContent = text;
        el.style.display = 'block';
        el.style.color = type === 'success' ? '#2ecc71' : '#e74c3c';
    }

    async placeOrder() {
        const termsCheckbox = document.getElementById('terms-agree');
        if (termsCheckbox && !termsCheckbox.checked) {
            this.showToast('Please agree to the terms and conditions', 'error');
            return;
        }

        const street = document.getElementById('addr-street')?.value?.trim();
        const city   = document.getElementById('addr-city')?.value?.trim()   || 'Kathmandu';
        const zip    = document.getElementById('addr-zip')?.value?.trim()    || '44600';
        const name   = document.getElementById('contact-name')?.value?.trim();
        const phone  = document.getElementById('contact-phone')?.value?.trim();

        if (!street) {
            this.showToast('Please enter your delivery address', 'error');
            document.getElementById('addr-street')?.focus(); return;
        }
        if (!name) {
            this.showToast('Please enter your full name', 'error');
            document.getElementById('contact-name')?.focus(); return;
        }
        if (!phone) {
            this.showToast('Please enter your phone number', 'error');
            document.getElementById('contact-phone')?.focus(); return;
        }

        const submitBtn     = document.getElementById('place-order-btn');
        submitBtn.disabled  = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing…';

        const orderData = {
            orderItems: this.cart.map(item => ({
                product: item.id   || '',
                name:    item.name,
                image:   item.image || '',
                price:   this.parsePrice(item.price),
                qty:     item.quantity,
                variant: item.variant || ''
            })),
            shippingAddress: {
                name,
                phone,
                address:    street,
                city,
                postalCode: zip,
                country:    'Nepal'
            },
            paymentMethod: this.selectedPaymentMethod,
            totalPrice:    this.finalTotal,
            promoCode:     this.promoCode  || '',
            discount:      this.promoDiscount || 0
        };

        try {
            const res  = await fetch('/api/orders', {
                method:  'POST',
                headers: {
                    'Content-Type':  'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify(orderData)
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Order failed. Please try again.');

            // ── Khalti Payment Flow ──────────────────────────────────
            if (this.selectedPaymentMethod === 'Khalti') {
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to Khalti…';

                try {
                    const khaltiRes = await fetch('/api/khalti/initiate', {
                        method:  'POST',
                        headers: {
                            'Content-Type':  'application/json',
                            'Authorization': `Bearer ${this.token}`
                        },
                        body: JSON.stringify({
                            orderId:    data._id,
                            amount:     this.finalTotal,
                            orderName:  `CloudBake Order`,
                            returnUrl:  `${window.location.origin}/payment-verify.html`,
                            websiteUrl: window.location.origin
                        })
                    });

                    const khaltiData = await khaltiRes.json();

                    if (!khaltiRes.ok || !khaltiData.success) {
                        const errMsg = khaltiData.message || 'Could not initiate Khalti payment.';
                        // Show error but order is already placed as Processing
                        this.showToast(errMsg + ' Your order is saved — you can retry payment.', 'error');
                        submitBtn.disabled  = false;
                        submitBtn.innerHTML = '<i class="fas fa-lock"></i> Place Order';
                        return;
                    }

                    // Save order info for the return page to use
                    sessionStorage.setItem('khalti_order_id', data._id);
                    sessionStorage.setItem('khalti_pidx', khaltiData.pidx);

                    this.clearCart();

                    // Save contact info locally
                    this.saveContactInfo(name, phone, street, city, zip);

                    // Redirect user to Khalti payment portal
                    window.location.href = khaltiData.payment_url;
                    return;

                } catch (khaltiErr) {
                    console.error('Khalti initiation failed:', khaltiErr);
                    this.showToast('Khalti connection failed. Your order is saved — you can retry from order history.', 'error');
                    submitBtn.disabled  = false;
                    submitBtn.innerHTML = '<i class="fas fa-lock"></i> Place Order';
                    return;
                }
            }

            // ── COD / Default Flow ───────────────────────────────────
            this.clearCart();
            this.saveContactInfo(name, phone, street, city, zip);

            // Refresh user profile in background
            try {
                const profileRes = await fetch('/api/auth/profile', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                });
                if (profileRes.ok) {
                    const profile  = await profileRes.json();
                    const existing = this.safeParseJSON(localStorage.getItem('cloudbakes_user')) || {};
                    localStorage.setItem('cloudbakes_user', JSON.stringify({ ...existing, ...profile }));
                }
            } catch (profileErr) {
                console.warn('Profile refresh after order failed:', profileErr);
            }

            const shortId   = String(data._id).slice(-8).toUpperCase();
            const orderIdEl = document.getElementById('order-id');
            if (orderIdEl) orderIdEl.textContent = shortId;

            const modal = document.getElementById('success-modal');
            if (modal) modal.classList.add('active');

        } catch (error) {
            console.error('Place order error:', error);
            this.showToast(error.message || 'Something went wrong. Please try again.', 'error');
            submitBtn.disabled  = false;
            submitBtn.innerHTML = '<i class="fas fa-lock"></i> Place Order';
        }
    }

    saveContactInfo(name, phone, street, city, zip) {
        try {
            const existing = this.safeParseJSON(localStorage.getItem('cloudbakes_user')) || {};
            const updated = {
                ...existing,
                name,
                phone,
                address: street,
                city,
                postalCode: zip
            };
            localStorage.setItem('cloudbakes_user', JSON.stringify(updated));
        } catch (saveErr) {
            console.warn('Could not save user contact locally:', saveErr);
        }
    }

    clearCart() {
        localStorage.removeItem('cloudbakes_cart');
        if (window.cartSystem) {
            window.cartSystem.cart = [];
            window.cartSystem.updateCartCount();
        }
    }

    safeParseJSON(str) {
        try { return JSON.parse(str); } catch { return null; }
    }

    showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.className   = `toast ${type}`;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3500);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.checkoutManager = new CheckoutManager();
});
