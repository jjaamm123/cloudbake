class Auth {
    static isLoggedIn() {
        return localStorage.getItem('cloudbakes_token') !== null;
    }

    static getUser() {
        try {
            const user = localStorage.getItem('cloudbakes_user');
            return user ? JSON.parse(user) : null;
        } catch (error) {
            console.error('Error parsing user data:', error);
            return null;
        }
    }

    static logout() {
        localStorage.removeItem('cloudbakes_token');
        localStorage.removeItem('cloudbakes_user');
        localStorage.removeItem('cloudbakes_cart');
        localStorage.removeItem('cloudbakes_cart_user');
        localStorage.removeItem('cloudbakeUser');
        localStorage.removeItem('isLoggedIn');
        localStorage.removeItem('cloudbake_viewed_products');
        if (window.cartSystem) {
            window.cartSystem.cart = [];
            window.cartSystem.updateCartCount();
        }
        window.location.href = 'login.html';
    }

    static injectNavbarStyles() {
        if (document.getElementById('cb-auth-nav-styles')) return;
        const style = document.createElement('style');
        style.id = 'cb-auth-nav-styles';
        style.textContent = `
            .nav-auth-menu { position: relative; display: inline-flex; align-items: center; }
            .nav-auth-btn {
                background: linear-gradient(135deg, #FFB7C5 0%, #ff8c42 100%);
                color: #fff;
                border: none;
                padding: 7px 14px;
                border-radius: 50px;
                display: inline-flex;
                align-items: center;
                gap: 7px;
                cursor: pointer;
                font-size: 13.5px;
                font-weight: 600;
                font-family: inherit;
                transition: transform 0.2s ease, box-shadow 0.2s ease;
            }
            .nav-auth-btn:hover {
                transform: translateY(-1px);
                box-shadow: 0 4px 12px rgba(255, 140, 66, 0.3);
            }
            .nav-auth-dropdown {
                position: absolute;
                top: calc(100% + 8px);
                right: 0;
                background: #fff;
                border-radius: 12px;
                box-shadow: 0 12px 30px rgba(0,0,0,0.12);
                min-width: 195px;
                padding: 6px 0;
                opacity: 0;
                visibility: hidden;
                transform: translateY(-6px);
                transition: all 0.2s ease;
                z-index: 2000;
                border: 1px solid #f0f0f0;
            }
            .nav-auth-dropdown.show {
                opacity: 1;
                visibility: visible;
                transform: translateY(0);
            }
            .nav-auth-item {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 9px 16px;
                color: #333;
                text-decoration: none;
                font-size: 13.5px;
                font-weight: 500;
                transition: background 0.15s ease, color 0.15s ease;
            }
            .nav-auth-item:hover { background: #fff5f7; color: #ff8c42; }
            .nav-auth-item i { width: 16px; text-align: center; }
            .nav-auth-dropdown hr { margin: 5px 0; border: none; border-top: 1px solid #eee; }
            .nav-auth-logout { color: #e74c3c !important; }
        `;
        document.head.appendChild(style);
    }

    static updateNavbar() {
        const authContainer = document.getElementById('nav-auth-container') || document.querySelector('.nav-auth');
        if (!authContainer) return;

        const token = localStorage.getItem('cloudbakes_token');
        const user = Auth.getUser();

        if (token) {
            Auth.injectNavbarStyles();
            const firstName = user?.name ? user.name.split(' ')[0] : 'Account';
            const isAdmin = user?.role === 'admin';

            authContainer.innerHTML = `
                <div class="nav-auth-menu">
                    <button type="button" class="nav-auth-btn" id="nav-auth-toggle">
                        <i class="fas fa-user-circle"></i>
                        <span>${firstName}</span>
                        <i class="fas fa-chevron-down" style="font-size:10px;"></i>
                    </button>
                    <div class="nav-auth-dropdown" id="nav-auth-dropdown">
                        <a href="dashboard.html" class="nav-auth-item">
                            <i class="fas fa-tachometer-alt"></i> Dashboard
                        </a>
                        <a href="account.html?tab=orders" class="nav-auth-item">
                            <i class="fas fa-shopping-bag"></i> My Orders
                        </a>
                        <a href="account.html" class="nav-auth-item">
                            <i class="fas fa-user-cog"></i> My Account
                        </a>
                        ${isAdmin ? `
                        <a href="admin-dashboard.html" class="nav-auth-item">
                            <i class="fas fa-shield-alt"></i> Admin Portal
                        </a>` : ''}
                        <hr>
                        <button type="button" class="nav-auth-item nav-auth-logout" id="nav-auth-logout" style="width:100%;background:none;border:none;cursor:pointer;text-align:left;font-family:inherit;">
                            <i class="fas fa-sign-out-alt"></i> Logout
                        </button>
                    </div>
                </div>
            `;

            const toggleBtn = document.getElementById('nav-auth-toggle');
            const dropdown = document.getElementById('nav-auth-dropdown');
            const logoutLink = document.getElementById('nav-auth-logout');

            if (toggleBtn && dropdown) {
                toggleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    dropdown.classList.toggle('show');
                });
                document.addEventListener('click', (e) => {
                    if (!authContainer.contains(e.target)) {
                        dropdown.classList.remove('show');
                    }
                });
            }

            if (logoutLink) {
                logoutLink.addEventListener('click', (e) => {
                    e.preventDefault();
                    Auth.logout();
                });
            }
        } else {
            authContainer.innerHTML = `
                <a href="login.html" class="login-link" style="text-decoration: none; color: #333; font-weight: 600; margin-left: 8px; padding: 7px 14px; border: 1.5px solid #FFB7C5; border-radius: 50px; font-size: 13.5px;">
                    Login
                </a>
            `;
        }
    }

    static initMobileMenu() {
        const hamburger = document.getElementById('hamburger');
        const navMenu = document.querySelector('.nav-menu');
        if (hamburger && navMenu && !hamburger.dataset.authNavBound) {
            hamburger.dataset.authNavBound = 'true';
            hamburger.addEventListener('click', () => {
                hamburger.classList.toggle('active');
                navMenu.classList.toggle('active');
            });
        }
    }
}

window.Auth = Auth;

document.addEventListener('DOMContentLoaded', () => {
    Auth.updateNavbar();
    Auth.initMobileMenu();
});
