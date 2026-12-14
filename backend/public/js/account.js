document.addEventListener('DOMContentLoaded', function() {
    
    // Tab switching
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            const targetTab = document.getElementById(`${tabId}-tab`);
            if (targetTab) targetTab.classList.add('active');

            if (tabId === 'orders') {
                loadUserOrders();
            }
        });
    });
    
    // Password change form
    const passwordForm = document.getElementById('password-form');
    if (passwordForm) {
        passwordForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const currentPassword = document.getElementById('current-password').value;
            const newPassword = document.getElementById('new-password').value;
            const confirmPassword = document.getElementById('confirm-password').value;
            const token = localStorage.getItem('cloudbakes_token');
            
            if (newPassword !== confirmPassword) {
                showToast('Passwords do not match!', 'error');
                return;
            }
            
            if (newPassword.length < 6) {
                showToast('Password must be at least 6 characters!', 'error');
                return;
            }

            try {
                const res = await fetch('/api/auth/password', {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                const data = await res.json();
                if (!res.ok) {
                    showToast(data.message || 'Could not update password', 'error');
                    return;
                }
                passwordForm.reset();
                showToast('Password updated successfully!');
            } catch (err) {
                console.error('Password update error:', err);
                showToast('Network error updating password', 'error');
            }
        });
    }

    // Profile form submit
    const profileForm = document.getElementById('profile-form');
    if (profileForm) {
        profileForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            const fullName = document.getElementById('full-name')?.value?.trim();
            const token = localStorage.getItem('cloudbakes_token');
            if (!token) return;

            try {
                const res = await fetch('/api/auth/profile', {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ name: fullName })
                });
                if (res.ok) {
                    showToast('Profile updated successfully!');
                    const accountNameEl = document.getElementById('account-name');
                    if (accountNameEl) accountNameEl.textContent = fullName;
                    const userData = JSON.parse(localStorage.getItem('cloudbakes_user') || '{}');
                    userData.name = fullName;
                    localStorage.setItem('cloudbakes_user', JSON.stringify(userData));
                }
            } catch (err) {
                showToast('Failed to update profile', 'error');
            }
        });
    }
    
    // Delivery address edit & save
    window.enableEdit = function(type) {
        if (type === 'delivery') {
            const phoneInput = document.getElementById('userPhone');
            const addressInput = document.getElementById('userAddress');
            const saveBtn = document.getElementById('saveDelivery');
            if (phoneInput) phoneInput.disabled = false;
            if (addressInput) addressInput.disabled = false;
            if (saveBtn) saveBtn.style.display = 'inline-block';
        }
    };

    const saveDeliveryBtn = document.getElementById('saveDelivery');
    if (saveDeliveryBtn) {
        saveDeliveryBtn.addEventListener('click', async function() {
            const phone = document.getElementById('userPhone')?.value?.trim();
            const address = document.getElementById('userAddress')?.value?.trim();
            const token = localStorage.getItem('cloudbakes_token');

            try {
                if (token) {
                    await fetch('/api/auth/profile', {
                        method: 'PUT',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ phone, address })
                    });
                }
                const userData = JSON.parse(localStorage.getItem('cloudbakes_user') || '{}');
                userData.phone = phone;
                userData.address = address;
                localStorage.setItem('cloudbakes_user', JSON.stringify(userData));

                document.getElementById('userPhone').disabled = true;
                document.getElementById('userAddress').disabled = true;
                saveDeliveryBtn.style.display = 'none';
                showToast('Delivery details saved successfully!');
            } catch (e) {
                showToast('Failed to save delivery details', 'error');
            }
        });
    }

    // Sign out button
    const signOutBtn = document.getElementById('delete-account-btn');
    if (signOutBtn) {
        signOutBtn.textContent = 'Sign Out';
        signOutBtn.addEventListener('click', function() {
            if (window.Auth && typeof Auth.logout === 'function') {
                Auth.logout();
            } else {
                localStorage.removeItem('cloudbakes_token');
                localStorage.removeItem('cloudbakes_user');
                localStorage.removeItem('cloudbakes_cart');
                localStorage.removeItem('cloudbakes_cart_user');
                window.location.href = 'login.html';
            }
        });
    }
    
    // Toast helper
    function showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        if (!toast) return;
        const toastText = toast.querySelector('span');
        
        if (toastText) {
            toastText.textContent = message;
        } else {
            toast.textContent = message;
        }
        toast.className = `toast ${type}`;
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(20px)';
        }, 3200);
    }
    window.showAccountToast = showToast;

    // Load account profile info
    async function initializeAccountData() {
        try {
            const userData = JSON.parse(localStorage.getItem('cloudbakes_user') || '{}');
            const token = localStorage.getItem('cloudbakes_token');
            
            if (!token || !userData.email) {
                localStorage.setItem('redirectAfterLogin', window.location.pathname + window.location.search);
                showToast('Please login to view account', 'error');
                setTimeout(() => {
                    window.location.href = 'login.html';
                }, 1200);
                return;
            }
            
            document.getElementById('account-name').textContent = userData.name || 'User';
            document.getElementById('account-email').textContent = userData.email;
            document.getElementById('rewards-points').textContent = userData.points || 0;
            
            if (document.getElementById('full-name')) {
                document.getElementById('full-name').value = userData.name || '';
            }
            if (document.getElementById('email')) {
                document.getElementById('email').value = userData.email || '';
            }
            if (document.getElementById('userPhone') && userData.phone) {
                document.getElementById('userPhone').value = userData.phone;
            }
            if (document.getElementById('userAddress') && userData.address) {
                document.getElementById('userAddress').value = userData.address;
            }

            const response = await fetch(`/api/auth/profile`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.ok) {
                const accountData = await response.json();
                
                document.getElementById('total-orders').textContent = accountData.orders || 0;
                document.getElementById('member-since').textContent = accountData.joinDate?.split('-')[0] || '2024';
                document.getElementById('rewards-points').textContent = accountData.points || 0;
                
                const tierEl = document.getElementById('account-tier');
                if (tierEl) tierEl.textContent = accountData.tier || 'Bronze';
                
                if (document.getElementById('full-name')) {
                    document.getElementById('full-name').value = accountData.name || userData.name || '';
                }
                if (document.getElementById('email')) {
                    document.getElementById('email').value = accountData.email || userData.email || '';
                }
                if (document.getElementById('userPhone') && accountData.phone) {
                    document.getElementById('userPhone').value = accountData.phone;
                }
                if (document.getElementById('userAddress') && accountData.address) {
                    document.getElementById('userAddress').value = accountData.address;
                }

                // Keep localStorage in sync
                const merged = { ...userData, ...accountData };
                localStorage.setItem('cloudbakes_user', JSON.stringify(merged));
            }
        } catch (error) {
            console.error('Error loading account data:', error);
        } finally {
            const overlay = document.getElementById('loading-overlay');
            if (overlay) overlay.style.display = 'none';
        }
    }

    initializeAccountData();
    loadUserOrders();

    // Open requested tab via query param (e.g. account.html?tab=orders)
    const initialTab = new URLSearchParams(window.location.search).get('tab');
    if (initialTab) {
        const targetBtn = document.querySelector(`.tab-btn[data-tab="${initialTab}"]`);
        if (targetBtn) targetBtn.click();
    }
});

function escapeAccountHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function initiateKhaltiRetry(orderId, retryBtn) {
    const token = localStorage.getItem('cloudbakes_token');
    if (!token) return;
    const origHtml = retryBtn.innerHTML;
    retryBtn.disabled = true;
    retryBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting...';

    try {
        const res = await fetch('/api/khalti/initiate', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                orderId,
                orderName: 'CloudBake Order',
                returnUrl: `${window.location.origin}/payment-verify.html`,
                websiteUrl: window.location.origin
            })
        });
        const data = await res.json();
        if (res.ok && data.success && data.payment_url) {
            sessionStorage.setItem('khalti_order_id', orderId);
            sessionStorage.setItem('khalti_pidx', data.pidx);
            window.location.href = data.payment_url;
            return;
        }
        alert(data.message || 'Could not initiate Khalti payment.');
    } catch (err) {
        console.error('Retry Khalti error:', err);
        alert('Network error connecting to Khalti.');
    }
    retryBtn.disabled = false;
    retryBtn.innerHTML = origHtml;
}

function createCustomOrderCard(order) {
    const card = document.createElement('div');
    card.className = 'order-card';
    card.style.cssText = 'border:1px solid #e8ecef;border-radius:12px;margin-bottom:16px;background:white;padding:18px 20px;box-shadow:0 2px 8px rgba(0,0,0,0.04);';
    const shortId = String(order._id).slice(-6).toUpperCase();
    const date = new Date(order.createdAt).toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric'
    });
    const statusStyle = getStatusStyle(order.status);
    const extras = [order.extras, order.eventDecorations].filter(Boolean).join(', ');
    card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div>
                <h4 style="margin:0;font-size:15.5px;color:#2c3e50;">Custom Cake #${shortId}</h4>
                <small style="color:#7f8c8d;">Requested ${date}${order.occasion ? ` · ${escapeAccountHtml(order.occasion)}` : ''}</small>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
                <span style="font-weight:700;color:#2c3e50;">NPR ${Number(order.finalPrice || 0).toFixed(0)}</span>
                <span class="badge" style="padding:5px 12px;border-radius:20px;font-size:12px;font-weight:700;background:${statusStyle.bg};color:${statusStyle.color};border:1px solid ${statusStyle.border};">
                    ${escapeAccountHtml(order.status || 'Pending')}
                </span>
            </div>
        </div>
        <div style="font-size:13px;color:#555;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <div><strong>Base:</strong> ${escapeAccountHtml(order.flavor || 'Not specified')}</div>
            <div><strong>Icing:</strong> ${escapeAccountHtml(order.icing || 'Not specified')}</div>
            <div><strong>Size &amp; Tiers:</strong> ${escapeAccountHtml(order.size || '8"')} · ${escapeAccountHtml(order.tiers || '1')} Tier(s) · ${escapeAccountHtml(order.layers || '2')} Layers</div>
            ${order.eventDate ? `<div><strong>Event Date:</strong> ${escapeAccountHtml(order.eventDate)}</div>` : ''}
            ${order.fillings ? `<div style="grid-column:1/-1;"><strong>Fillings:</strong> ${escapeAccountHtml(order.fillings)}</div>` : ''}
            ${extras ? `<div style="grid-column:1/-1;"><strong>Extras:</strong> ${escapeAccountHtml(extras)}</div>` : ''}
        </div>
    `;
    return card;
}

// Load user orders with expandable details, Khalti retry, custom orders, and cancellation
async function loadUserOrders() {
    try {
        const token = localStorage.getItem('cloudbakes_token');
        if (!token) return;
        
        const ordersTab = document.getElementById('orders-tab');
        if (!ordersTab) return;
        const ordersList = ordersTab.querySelector('.orders-list');
        if (!ordersList) return;

        ordersList.innerHTML = `
            <div style="text-align:center;padding:30px;color:#888;">
                <i class="fas fa-spinner fa-spin" style="font-size:24px;color:#ff8c42;"></i>
                <p style="margin-top:10px;">Loading your delicious order history...</p>
            </div>
        `;
        
        const [ordersResult, customResult] = await Promise.allSettled([
            fetch('/api/orders', { headers: { 'Authorization': `Bearer ${token}` } }),
            fetch('/api/orders/custom/my', { headers: { 'Authorization': `Bearer ${token}` } })
        ]);

        const response = ordersResult.status === 'fulfilled' ? ordersResult.value : null;
        let customOrders = [];
        if (customResult.status === 'fulfilled' && customResult.value.ok) {
            const cData = await customResult.value.json();
            customOrders = cData.orders || [];
        }
        
        if (response && response.ok) {
            const data = await response.json();
            ordersList.innerHTML = '';
            const stdOrders = data.orders || [];
            
            if (stdOrders.length === 0 && customOrders.length === 0) {
                ordersList.innerHTML = `
                    <div class="order-card" style="text-align:center;padding:40px 20px;color:#888;background:white;">
                        <i class="fas fa-shopping-bag" style="font-size:48px;color:#ddd;margin-bottom:15px;display:block;"></i>
                        <h3 style="color:#2c3e50;margin-bottom:8px;">No orders found</h3>
                        <p style="margin-bottom:20px;">You haven't placed any orders yet. Discover our fresh artisanal bakes!</p>
                        <a href="menu.html" class="btn-primary" style="display:inline-block;text-decoration:none;">Explore Menu</a>
                    </div>`;
                return;
            }
            
            stdOrders.forEach(order => {
                ordersList.appendChild(createExpandableOrderCard(order));
            });

            if (customOrders.length > 0) {
                const heading = document.createElement('h3');
                heading.style.cssText = 'margin:24px 0 12px;color:#2c3e50;font-size:17px;';
                heading.textContent = 'Custom Cake Requests';
                ordersList.appendChild(heading);
                customOrders.forEach(co => ordersList.appendChild(createCustomOrderCard(co)));
            }
        } else {
            ordersList.innerHTML = `
                <div style="text-align:center;padding:30px;color:#e74c3c;">
                    <i class="fas fa-exclamation-triangle" style="font-size:28px;"></i>
                    <p style="margin-top:8px;">Could not load orders. Please refresh or try again later.</p>
                </div>`;
        }
    } catch (error) {
        console.error('Error loading orders:', error);
    }
}

function getStatusStyle(status) {
    switch(status) {
        case 'Processing':       return { bg: '#fff3e0', color: '#e67e22', border: '#ffe0b2' };
        case 'Confirmed':        return { bg: '#e1f5fe', color: '#0288d1', border: '#b3e5fc' };
        case 'Out for Delivery': return { bg: '#e8f0fe', color: '#1565c0', border: '#c2d7fa' };
        case 'Delivered':        return { bg: '#e8f5e9', color: '#2e7d32', border: '#c8e6c9' };
        case 'Cancelled':        return { bg: '#ffebee', color: '#c62828', border: '#ffcdd2' };
        default:                 return { bg: '#f5f5f5', color: '#555555', border: '#e0e0e0' };
    }
}

function createExpandableOrderCard(order) {
    const card = document.createElement('div');
    card.className = 'order-card';
    card.style.cssText = 'border:1px solid #e8ecef;border-radius:12px;margin-bottom:18px;background:white;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);transition:box-shadow 0.2s;';

    const shortId = String(order._id).slice(-8).toUpperCase();
    const date = new Date(order.createdAt).toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const statusStyle = getStatusStyle(order.status);
    const itemCount = order.orderItems ? order.orderItems.reduce((sum, i) => sum + i.qty, 0) : 0;
    const isProcessing = order.status === 'Processing';

    // Order card header
    const header = document.createElement('div');
    header.className = 'order-header';
    header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:16px 20px;cursor:pointer;user-select:none;background:#ffffff;border-bottom:1px solid #f2f4f7;';
    header.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:40px;height:40px;border-radius:8px;background:#fff5ed;display:flex;align-items:center;justify-content:center;color:#ff8c42;font-size:18px;">
                <i class="fas fa-receipt"></i>
            </div>
            <div>
                <div style="display:flex;align-items:center;gap:8px;">
                    <h3 style="margin:0;font-size:16px;color:#2c3e50;font-weight:700;">Order #${shortId}</h3>
                    <span style="font-size:11px;color:#888;">(${itemCount} item${itemCount !== 1 ? 's' : ''})</span>
                </div>
                <span style="font-size:12.5px;color:#7f8c8d;margin-top:2px;display:block;">${date}</span>
            </div>
        </div>
        <div style="display:flex;align-items:center;gap:14px;">
            <span style="font-size:16px;font-weight:700;color:#2c3e50;">NPR ${Number(order.totalPrice).toFixed(0)}</span>
            <span class="order-status-badge badge" style="padding:5px 12px;border-radius:20px;font-size:12px;font-weight:700;background:${statusStyle.bg};color:${statusStyle.color};border:1px solid ${statusStyle.border};">
                ${order.status}
            </span>
            <div class="expand-icon" style="width:28px;height:28px;border-radius:50%;background:#f5f6fa;display:flex;align-items:center;justify-content:center;color:#7f8c8d;transition:transform 0.3s;">
                <i class="fas fa-chevron-down" style="font-size:11px;"></i>
            </div>
        </div>
    `;

    // Expandable details container
    const details = document.createElement('div');
    details.className = 'order-details-body';
    details.style.cssText = 'display:none;padding:20px;background:#fafbfc;';

    // Status tracker
    let trackerHTML = '';
    if (order.status !== 'Cancelled' && order.status !== 'Delivered') {
        trackerHTML = getTrackerHTML(order.status);
    } else if (order.status === 'Cancelled') {
        trackerHTML = `
            <div style="background:#fee2e2;border:1px solid #fca5a5;color:#991b1b;padding:12px 16px;border-radius:8px;margin-bottom:16px;display:flex;align-items:center;gap:10px;">
                <i class="fas fa-times-circle" style="font-size:18px;"></i>
                <span style="font-size:13.5px;font-weight:600;">This order was cancelled.</span>
            </div>
        `;
    } else if (order.status === 'Delivered') {
        trackerHTML = `
            <div style="background:#e8f5e9;border:1px solid #c8e6c9;color:#2e7d32;padding:12px 16px;border-radius:8px;margin-bottom:16px;display:flex;align-items:center;gap:10px;">
                <i class="fas fa-check-circle" style="font-size:18px;"></i>
                <span style="font-size:13.5px;font-weight:600;">Delivered safely! Enjoy your fresh bakes.</span>
            </div>
        `;
    }

    // Order items list
    let itemsHTML = `
        <div style="background:white;border:1px solid #e8ecef;border-radius:10px;padding:16px;margin-bottom:16px;">
            <h4 style="margin:0 0 12px;font-size:14px;color:#2c3e50;display:flex;align-items:center;gap:8px;">
                <i class="fas fa-box" style="color:#ff8c42;"></i> Items in this Order
            </h4>
            <div class="order-items-table">
    `;
    if (order.orderItems && order.orderItems.length > 0) {
        order.orderItems.forEach(item => {
            const variantTag = item.variant === 'piece' ? '🍰 Piece'
                             : item.variant === 'whole' ? '🎂 Whole Cake'
                             : '';
            itemsHTML += `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px dashed #eee;gap:12px;">
                    <div style="display:flex;align-items:center;gap:12px;">
                        <img src="${escapeAccountHtml(item.image || 'img/donut-1-svgrepo-com.svg')}" alt="${escapeAccountHtml(item.name)}" 
                             style="width:52px;height:52px;border-radius:8px;object-fit:cover;border:1px solid #eee;"
                             onerror="this.src='img/donut-1-svgrepo-com.svg'">
                        <div>
                            <div style="font-weight:600;font-size:14px;color:#2c3e50;">${escapeAccountHtml(item.name)}</div>
                            ${variantTag ? `<span style="font-size:11.5px;color:#ff8c42;font-weight:600;">${variantTag}</span> · ` : ''}
                            <span style="font-size:12.5px;color:#7f8c8d;">Qty: ${item.qty} × NPR ${Number(item.price).toFixed(0)}</span>
                        </div>
                    </div>
                    <div style="font-weight:700;color:#2c3e50;font-size:14px;">
                        NPR ${(item.qty * item.price).toFixed(0)}
                    </div>
                </div>
            `;
        });
    }
    itemsHTML += `
            </div>
        </div>
    `;

    // Shipping and delivery address
    const addr = order.shippingAddress || {};
    const addressStr = [addr.address, addr.city, addr.postalCode, addr.country].filter(Boolean).join(', ');
    const deliveryHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px;">
            <div style="background:white;border:1px solid #e8ecef;border-radius:10px;padding:16px;">
                <h4 style="margin:0 0 10px;font-size:13.5px;color:#2c3e50;display:flex;align-items:center;gap:8px;">
                    <i class="fas fa-map-marker-alt" style="color:#ff8c42;"></i> Delivery Address
                </h4>
                <div style="font-size:13px;color:#555;line-height:1.6;">
                    ${addr.name ? `<strong>Recipient:</strong> ${escapeAccountHtml(addr.name)}<br>` : ''}
                    ${addr.phone ? `<strong>Phone:</strong> ${escapeAccountHtml(addr.phone)}<br>` : ''}
                    <strong>Address:</strong> ${escapeAccountHtml(addressStr || 'Address provided at checkout')}
                </div>
            </div>

            <div style="background:white;border:1px solid #e8ecef;border-radius:10px;padding:16px;">
                <h4 style="margin:0 0 10px;font-size:13.5px;color:#2c3e50;display:flex;align-items:center;gap:8px;">
                    <i class="fas fa-credit-card" style="color:#ff8c42;"></i> Payment & Summary
                </h4>
                <div style="font-size:13px;color:#555;line-height:1.6;">
                    <strong>Payment Method:</strong> ${escapeAccountHtml(order.paymentMethod || 'Cash on Delivery (COD)')}<br>
                    ${order.promoCode ? `<strong>Promo Code:</strong> <span style="color:#2ecc71;font-weight:bold;">${escapeAccountHtml(order.promoCode)} (${order.discount || 0}% OFF)</span><br>` : ''}
                    <strong>Order Status:</strong> <span style="font-weight:bold;color:${statusStyle.color};">${escapeAccountHtml(order.status)}</span><br>
                    <strong>Grand Total:</strong> <span style="font-size:15px;font-weight:700;color:#2c3e50;">NPR ${Number(order.totalPrice).toFixed(0)}</span>
                </div>
            </div>
        </div>
    `;

    // Action buttons (Retry Khalti Payment & Cancel Order while Processing)
    const canRetryKhalti = order.paymentMethod === 'Khalti' && !order.isPaid && isProcessing;
    let actionsHTML = '';
    if (isProcessing) {
        actionsHTML = `
            <div style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:12px;margin-top:10px;padding-top:14px;border-top:1px solid #eee;">
                <span style="font-size:12px;color:#888;margin-right:auto;">Order can be cancelled while in Processing status.</span>
                ${canRetryKhalti ? `
                <button class="retry-khalti-btn" data-order-id="${order._id}"
                        style="background:#5C2D91;color:#fff;border:none;padding:9px 18px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:0.2s;">
                    <i class="fas fa-wallet"></i> Retry Khalti Payment
                </button>` : ''}
                <button class="cancel-order-btn" data-order-id="${order._id}"
                        style="background:#fee2e2;color:#b91c1c;border:1px solid #f87171;padding:9px 18px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:0.2s;">
                    <i class="fas fa-times-circle"></i> Cancel Order
                </button>
            </div>
        `;
    } else if (order.status !== 'Cancelled') {
        actionsHTML = `
            <div style="display:flex;justify-content:flex-end;align-items:center;margin-top:10px;padding-top:14px;border-top:1px solid #eee;">
                <span style="font-size:12px;color:#888;">
                    ${order.status === 'Confirmed' ? 'Order is already being baked and cannot be cancelled.' : 
                      order.status === 'Out for Delivery' ? 'Order is out for delivery and cannot be cancelled.' : 
                      'Order completed.'}
                </span>
            </div>
        `;
    }

    details.innerHTML = trackerHTML + itemsHTML + deliveryHTML + actionsHTML;

    card.appendChild(header);
    card.appendChild(details);

    // Toggle expand/collapse on click
    header.addEventListener('click', () => {
        const isOpen = details.style.display === 'block';
        details.style.display = isOpen ? 'none' : 'block';
        const icon = header.querySelector('.expand-icon');
        if (icon) {
            icon.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(180deg)';
        }
    });

    header.addEventListener('mouseenter', () => { header.style.background = '#fafbfc'; });
    header.addEventListener('mouseleave', () => { header.style.background = '#ffffff'; });

    const retryBtn = details.querySelector('.retry-khalti-btn');
    if (retryBtn) {
        retryBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            initiateKhaltiRetry(order._id, retryBtn);
        });
    }

    // Cancel order event handler
    const cancelBtn = details.querySelector('.cancel-order-btn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!confirm(`Are you sure you want to cancel Order #${shortId}? This will restock the items and cancel preparation.`)) {
                return;
            }

            const token = localStorage.getItem('cloudbakes_token');
            if (!token) return;

            cancelBtn.disabled = true;
            cancelBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Cancelling...';

            try {
                const res = await fetch(`/api/orders/${order._id}/cancel`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                });
                const data = await res.json();

                if (res.ok) {
                    if (window.showAccountToast) {
                        window.showAccountToast('Order cancelled successfully!', 'success');
                    } else {
                        alert('Order cancelled successfully!');
                    }
                    // Reload order history to show updated status
                    loadUserOrders();
                } else {
                    alert(data.message || 'Could not cancel order.');
                    cancelBtn.disabled = false;
                    cancelBtn.innerHTML = '<i class="fas fa-times-circle"></i> Cancel Order';
                }
            } catch (err) {
                console.error('Cancel order error:', err);
                alert('An error occurred while cancelling order.');
                cancelBtn.disabled = false;
                cancelBtn.innerHTML = '<i class="fas fa-times-circle"></i> Cancel Order';
            }
        });
    }

    return card;
}

function getTrackerHTML(status) {
    if (status === 'Cancelled' || status === 'Delivered') return '';
    
    let step = 0;
    if (status === 'Processing') step = 1;
    else if (status === 'Confirmed') step = 2;
    else if (status === 'Out for Delivery') step = 3;
    
    return `
        <div class="order-tracker" style="display:flex;justify-content:space-between;align-items:center;position:relative;padding:12px 0 20px;margin-bottom:16px;background:white;border-radius:10px;border:1px solid #e8ecef;">
            <div style="position:absolute;top:25px;left:12%;right:12%;height:3px;background:#e8ecef;z-index:1;"></div>
            <div style="position:relative;z-index:2;text-align:center;width:25%;">
                <div style="width:28px;height:28px;border-radius:50%;background:${step >= 1 ? (step > 1 ? '#2ecc71' : '#ff8c42') : '#e0e0e0'};color:white;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:12px;font-weight:bold;${step === 1 ? 'box-shadow:0 0 10px rgba(255,140,66,0.5);' : ''}">
                    ${step > 1 ? '✓' : '1'}
                </div>
                <span style="font-size:11px;color:${step >= 1 ? '#2c3e50' : '#888'};font-weight:700;text-transform:uppercase;">Received</span>
            </div>
            <div style="position:relative;z-index:2;text-align:center;width:25%;">
                <div style="width:28px;height:28px;border-radius:50%;background:${step >= 2 ? (step > 2 ? '#2ecc71' : '#ff8c42') : '#e0e0e0'};color:white;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:12px;font-weight:bold;${step === 2 ? 'box-shadow:0 0 10px rgba(255,140,66,0.5);' : ''}">
                    ${step > 2 ? '✓' : '2'}
                </div>
                <span style="font-size:11px;color:${step >= 2 ? '#2c3e50' : '#888'};font-weight:700;text-transform:uppercase;">Baking</span>
            </div>
            <div style="position:relative;z-index:2;text-align:center;width:25%;">
                <div style="width:28px;height:28px;border-radius:50%;background:${step >= 3 ? (step > 3 ? '#2ecc71' : '#ff8c42') : '#e0e0e0'};color:white;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:12px;font-weight:bold;${step === 3 ? 'box-shadow:0 0 10px rgba(255,140,66,0.5);' : ''}">
                    ${step > 3 ? '✓' : '3'}
                </div>
                <span style="font-size:11px;color:${step >= 3 ? '#2c3e50' : '#888'};font-weight:700;text-transform:uppercase;">Out for Delivery</span>
            </div>
            <div style="position:relative;z-index:2;text-align:center;width:25%;">
                <div style="width:28px;height:28px;border-radius:50%;background:${step >= 4 ? '#2ecc71' : '#e0e0e0'};color:white;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:12px;font-weight:bold;">
                    4
                </div>
                <span style="font-size:11px;color:${step >= 4 ? '#2ecc71' : '#888'};font-weight:700;text-transform:uppercase;">Delivered</span>
            </div>
        </div>
    `;
}
