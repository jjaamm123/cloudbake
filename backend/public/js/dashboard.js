function escapeDashHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

document.addEventListener('DOMContentLoaded', async () => {

    const API   = '/api';
    const token = localStorage.getItem('cloudbakes_token');

    const userData = safeParseJSON(localStorage.getItem('cloudbakes_user')) || {};

    if (!token) {
        localStorage.setItem('redirectAfterLogin', 'dashboard.html');
        alert('Please log in to view your dashboard.');
        window.location.href = 'login.html';
        return;
    }

    const cachedName = userData.name || userData.username
                    || userData.email?.split('@')[0] || 'Valued Customer';

    setEl('user-name',  cachedName);
    setEl('user-email', userData.email || '');

    if (userData.tier || userData.points !== undefined) {
        renderLoyalty({
            tier:         userData.tier  || 'bronze',
            points:       userData.points ?? 0,
            nextTier:     userData.nextTier,
            pointsNeeded: userData.pointsNeeded
        });
    }

    try {
        const profileRes = await fetch(`${API}/auth/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (profileRes.ok) {
            const profile = await profileRes.json();

            setEl('user-name',  profile.name  || cachedName);
            setEl('user-email', profile.email || '');

            renderLoyalty({
                tier:         profile.tier         || 'bronze',
                points:       profile.points        ?? 0,
                nextTier:     profile.nextTier,
                pointsNeeded: profile.pointsNeeded
            });

            const merged = { ...userData, ...profile };
            localStorage.setItem('cloudbakes_user', JSON.stringify(merged));

        } else if (profileRes.status === 401) {
            localStorage.removeItem('cloudbakes_token');
            localStorage.removeItem('cloudbakes_user');
            localStorage.removeItem('cloudbakes_cart');
            window.location.href = 'login.html';
            return;
        }
    } catch (profileErr) {
        console.warn('Profile fetch failed, using cached data.', profileErr);
    }

    await loadDashboardOrders();

    document.getElementById('logout-btn').addEventListener('click', () => {
        if (window.Auth && typeof Auth.logout === 'function') {
            Auth.logout();
        } else {
            localStorage.removeItem('cloudbakes_token');
            localStorage.removeItem('cloudbakes_user');
            localStorage.removeItem('cloudbakes_cart');
            localStorage.removeItem('cloudbakes_cart_user');
            localStorage.removeItem('isLoggedIn');
            window.location.href = 'login.html';
        }
    });
});

async function loadDashboardOrders() {
    const API = '/api';
    const token = localStorage.getItem('cloudbakes_token');
    const userData = safeParseJSON(localStorage.getItem('cloudbakes_user')) || {};

    try {
        const ordersRes = await fetch(`${API}/orders`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!ordersRes.ok) throw new Error(`HTTP ${ordersRes.status}`);

        const data   = await ordersRes.json();
        const orders = Array.isArray(data) ? data : (data.orders || []);

        renderOrders(orders);

        if (!userData.tier) {
            renderLoyaltyFromSpend(orders);
        }

        if (orders.length > 0) {
            const badge = document.getElementById('orders-count-badge');
            if (badge) {
                badge.textContent     = `${orders.length} order${orders.length !== 1 ? 's' : ''}`;
                badge.style.display   = 'inline-block';
            }
        }

    } catch (error) {
        console.error('Dashboard orders error:', error);
        document.getElementById('orders-list').innerHTML = `
            <tr>
                <td colspan="4" class="table-status-cell table-error">
                    <i class="fas fa-exclamation-circle"></i>
                    Failed to load orders. Please try again later.
                </td>
            </tr>`;
    }
}

function renderOrders(orders) {
    const tbody = document.getElementById('orders-list');

    if (!orders || orders.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="table-status-cell">
                    🍰 You haven't placed any orders yet.
                    <a href="menu.html" style="color:#ff85a2; font-weight:600; margin-left:6px;">Browse our menu!</a>
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = orders.map(order => {
        const date = new Date(order.createdAt).toLocaleDateString('en-US', {
            year: 'numeric', month: 'short', day: 'numeric'
        });

        let statusClass, statusText;
        const s = (order.status || '').toLowerCase();

        if (order.isDelivered || s === 'delivered') {
            statusClass = 'status-delivered';
            statusText  = 'Delivered';
        } else if (s === 'cancelled') {
            statusClass = 'status-cancelled';
            statusText  = 'Cancelled';
        } else if (s === 'out for delivery' || s === 'out-for-delivery') {
            statusClass = 'status-out';
            statusText  = 'Out for Delivery';
        } else {
            statusClass = 'status-processing';
            statusText  = order.status || 'Processing';
        }

        const shortId = String(order._id).slice(-8).toUpperCase();
        const itemCount = order.orderItems ? order.orderItems.reduce((sum, i) => sum + i.qty, 0) : 0;
        const addr = order.shippingAddress || {};
        const addressStr = [addr.address, addr.city, addr.postalCode, addr.country].filter(Boolean).join(', ');
        const isProcessing = order.status === 'Processing';

        const itemsRows = (order.orderItems || []).map(i => {
            const variantTag = i.variant === 'piece' ? '🍰 Piece' : i.variant === 'whole' ? '🎂 Whole' : '';
            return `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px dashed #eee;gap:10px;">
                    <div style="display:flex;align-items:center;gap:10px;">
                        <img src="${escapeDashHtml(i.image || 'img/donut-1-svgrepo-com.svg')}" alt="${escapeDashHtml(i.name)}"
                             style="width:42px;height:42px;border-radius:6px;object-fit:cover;border:1px solid #eee;"
                             onerror="this.src='img/donut-1-svgrepo-com.svg'">
                        <div>
                            <span style="font-weight:600;font-size:13.5px;color:#2c3e50;">${escapeDashHtml(i.name)}</span>
                            ${variantTag ? `<span style="font-size:11px;color:#ff85a2;font-weight:600;margin-left:6px;">${variantTag}</span>` : ''}
                            <div style="font-size:12px;color:#777;">Qty: ${i.qty} × NPR ${Number(i.price).toFixed(0)}</div>
                        </div>
                    </div>
                    <div style="font-weight:700;color:#2c3e50;font-size:13.5px;">
                        NPR ${(i.qty * i.price).toFixed(0)}
                    </div>
                </div>
            `;
        }).join('');

        return `
            <tr class="order-summary-row" onclick="toggleDashboardOrder('${order._id}')" style="cursor:pointer;" title="Click to view/hide order details">
                <td class="order-id-cell">
                    <div style="display:flex;align-items:center;gap:6px;">
                        <i class="fas fa-chevron-right" id="arrow-${order._id}" style="font-size:11px;color:#aaa;transition:transform 0.2s;"></i>
                        <strong>#${shortId}</strong>
                    </div>
                </td>
                <td>${date}</td>
                <td class="order-amount-cell">NPR ${Number(order.totalPrice).toFixed(0)}</td>
                <td>
                    <span class="status-badge ${statusClass}">${statusText}</span>
                </td>
            </tr>
            <tr id="details-row-${order._id}" style="display:none;">
                <td colspan="4" style="padding:0;background:#fafbfc;border-bottom:2px solid #e8ecef;">
                    <div style="padding:18px 24px;">
                        <!-- Items Header -->
                        <div style="font-weight:700;font-size:13px;color:#2c3e50;margin-bottom:10px;display:flex;align-items:center;gap:6px;">
                            <i class="fas fa-boxes" style="color:#ff85a2;"></i> Order Items (${itemCount})
                        </div>
                        <div style="background:white;border:1px solid #e8ecef;border-radius:8px;padding:10px 16px;margin-bottom:14px;">
                            ${itemsRows}
                        </div>

                        <!-- Details Grid -->
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
                            <div style="background:white;border:1px solid #e8ecef;border-radius:8px;padding:12px 14px;font-size:12.5px;color:#555;">
                                <strong style="color:#2c3e50;display:block;margin-bottom:6px;"><i class="fas fa-map-marker-alt" style="color:#ff85a2;"></i> Delivery Details:</strong>
                                ${addr.name ? `<strong>Name:</strong> ${escapeDashHtml(addr.name)}<br>` : ''}
                                ${addr.phone ? `<strong>Phone:</strong> ${escapeDashHtml(addr.phone)}<br>` : ''}
                                <strong>Address:</strong> ${escapeDashHtml(addressStr || 'Provided at checkout')}
                            </div>
                            <div style="background:white;border:1px solid #e8ecef;border-radius:8px;padding:12px 14px;font-size:12.5px;color:#555;">
                                <strong style="color:#2c3e50;display:block;margin-bottom:6px;"><i class="fas fa-info-circle" style="color:#ff85a2;"></i> Payment & Summary:</strong>
                                <strong>Method:</strong> ${escapeDashHtml(order.paymentMethod || 'COD')}<br>
                                ${order.promoCode ? `<strong>Promo:</strong> <span style="color:#2ecc71;">${escapeDashHtml(order.promoCode)} (${order.discount || 0}% off)</span><br>` : ''}
                                <strong>Total:</strong> <span style="font-weight:700;color:#2c3e50;font-size:14px;">NPR ${Number(order.totalPrice).toFixed(0)}</span>
                            </div>
                        </div>

                        <!-- Actions if Processing -->
                        <div style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:10px;padding-top:10px;border-top:1px solid #eee;">
                            ${isProcessing ? `
                                <span style="font-size:12px;color:#888;margin-right:auto;">Order can be cancelled while in Processing status.</span>
                                ${order.paymentMethod === 'Khalti' && !order.isPaid ? `
                                <button onclick="retryDashboardKhalti('${order._id}', this)"
                                        style="background:#5C2D91;color:#fff;border:none;padding:7px 16px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;">
                                    <i class="fas fa-wallet"></i> Retry Khalti Payment
                                </button>` : ''}
                                <button class="btn-cancel-dash" onclick="cancelDashboardOrder('${order._id}', '#${shortId}')"
                                        style="background:#fee2e2;color:#b91c1c;border:1px solid #f87171;padding:7px 16px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;">
                                    <i class="fas fa-times-circle"></i> Cancel Order
                                </button>
                            ` : `
                                <span style="font-size:12px;color:#888;">
                                    ${order.status === 'Cancelled' ? 'This order was cancelled.' : 
                                      order.status === 'Delivered' ? 'Order delivered.' : 
                                      'Order is being prepared and cannot be cancelled.'}
                                </span>
                            `}
                        </div>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

window.toggleDashboardOrder = function(orderId) {
    const detailsRow = document.getElementById(`details-row-${orderId}`);
    const arrow = document.getElementById(`arrow-${orderId}`);
    if (detailsRow) {
        const isHidden = detailsRow.style.display === 'none';
        detailsRow.style.display = isHidden ? 'table-row' : 'none';
        if (arrow) {
            arrow.style.transform = isHidden ? 'rotate(90deg)' : 'rotate(0deg)';
        }
    }
};

window.retryDashboardKhalti = async function(orderId, btnEl) {
    const token = localStorage.getItem('cloudbakes_token');
    if (!token) return;
    const orig = btnEl ? btnEl.innerHTML : '';
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting...';
    }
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
    if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = orig;
    }
};

window.cancelDashboardOrder = async function(orderId, orderLabel) {
    if (!confirm(`Are you sure you want to cancel order ${orderLabel}?`)) return;

    const token = localStorage.getItem('cloudbakes_token');
    if (!token) return;

    try {
        const res = await fetch(`/api/orders/${orderId}/cancel`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        const data = await res.json();

        if (res.ok) {
            alert('Order cancelled successfully.');
            await loadDashboardOrders();
        } else {
            alert(data.message || 'Could not cancel order.');
        }
    } catch (e) {
        console.error('Cancel order error:', e);
        alert('Failed to cancel order.');
    }
};

const TIERS = {
    bronze: {
        label:      'Bronze Member',
        icon:       'fas fa-medal',
        color:      '#cd7f32',
        textColor:  'white',
        next:       'Silver',
        threshold:  500,
        prev:       0,
        perks:      ['Earn 1 pt per NPR 10 spent', 'Live order status tracking']
    },
    silver: {
        label:      'Silver Member',
        icon:       'fas fa-star',
        color:      '#a8a9ad',
        textColor:  '#333',
        next:       'Gold',
        threshold:  1500,
        prev:       500,
        perks:      ['Earn 1 pt per NPR 10 spent', 'Silver member status', 'Live order status tracking']
    },
    gold: {
        label:      'Gold Member',
        icon:       'fas fa-crown',
        color:      '#ffd700',
        textColor:  '#333',
        next:       'Platinum',
        threshold:  3000,
        prev:       1500,
        perks:      ['Earn 1 pt per NPR 10 spent', 'Gold member status', 'Live order status tracking']
    },
    platinum: {
        label:      'Platinum Member',
        icon:       'fas fa-gem',
        color:      '#6366f1',
        textColor:  'white',
        next:       null,
        threshold:  null,
        prev:       3000,
        perks:      ['Earn 1 pt per NPR 10 spent', 'Top Platinum member status', 'Live order status tracking']
    }
};

function renderLoyalty({ tier, points, nextTier, pointsNeeded }) {
    const tierKey  = (tier || 'bronze').toLowerCase();
    const tierInfo = TIERS[tierKey] || TIERS.bronze;

    const badge = document.getElementById('loyalty-badge');
    if (badge) {
        badge.className             = `loyalty-badge tier-${tierKey}`;
        badge.innerHTML             = `<i class="${tierInfo.icon}"></i> ${tierInfo.label}`;
        badge.style.background      = tierInfo.color;
        badge.style.color           = tierInfo.textColor;
    }

    const progressWrap = document.getElementById('loyalty-progress-wrap');
    const barFill      = document.getElementById('loyalty-bar-fill');
    const curLabel     = document.getElementById('tier-current-label');
    const nxtLabel     = document.getElementById('tier-next-label');

    if (tierInfo.next && progressWrap) {
        progressWrap.style.display = 'block';
        if (curLabel) curLabel.textContent = tierInfo.label.replace(' Member', '');
        if (nxtLabel) nxtLabel.textContent = tierInfo.next;

        const pct = tierInfo.threshold
            ? Math.min(100, Math.round(
                ((points - tierInfo.prev) / (tierInfo.threshold - tierInfo.prev)) * 100
              ))
            : 100;

        if (barFill) {
            barFill.style.width      = `${pct}%`;
            barFill.style.background = tierInfo.color;
        }
    } else if (progressWrap) {
        progressWrap.style.display = 'none';
    }

    const text = document.getElementById('loyalty-text');
    if (text) {
        if (tierInfo.next) {
            const needed = pointsNeeded ?? (tierInfo.threshold - points);
            text.innerHTML = `
                <i class="fas fa-info-circle"></i>
                <strong>${points}</strong> points · Earn
                <strong>${Math.max(0, needed)}</strong> more to reach ${tierInfo.next}
                <span class="loyalty-rate">(1 pt per NPR 10 spent)</span>`;
        } else {
            text.innerHTML = `<i class="fas fa-star"></i> You've reached ${tierInfo.label} — the highest tier!`;
        }
    }

    const perksEl = document.getElementById('loyalty-perks');
    if (perksEl) {
        perksEl.innerHTML = tierInfo.perks.map(p =>
            `<span class="loyalty-perk"><i class="fas fa-check-circle"></i> ${p}</span>`
        ).join('');
    }
}

function renderLoyaltyFromSpend(orders) {
    const validOrders = (orders || []).filter(o => o.status !== 'Cancelled');
    const totalSpent = validOrders.reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);

    let tier, points, pointsNeeded, nextTier;

    if (totalSpent >= 30000) {
        tier = 'platinum'; points = Math.floor(totalSpent / 10); pointsNeeded = 0; nextTier = null;
    } else if (totalSpent >= 15000) {
        tier = 'gold';
        points       = Math.floor(totalSpent / 10);
        pointsNeeded = Math.max(0, 3000 - points);
        nextTier     = 'platinum';
    } else if (totalSpent >= 5000) {
        tier = 'silver';
        points       = Math.floor(totalSpent / 10);
        pointsNeeded = Math.max(0, 1500 - points);
        nextTier     = 'gold';
    } else {
        tier = 'bronze';
        points       = Math.floor(totalSpent / 10);
        pointsNeeded = Math.max(0, 500 - points);
        nextTier     = 'silver';
    }

    renderLoyalty({ tier, points, pointsNeeded, nextTier });
}

function setEl(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function safeParseJSON(str) {
    try { return JSON.parse(str); } catch { return null; }
}
