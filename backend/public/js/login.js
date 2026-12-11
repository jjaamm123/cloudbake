const loginForm = document.getElementById('loginForm');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const togglePassword = document.getElementById('togglePassword');
const loginBtn = document.querySelector('.btn-login');
const btnSpinner = document.querySelector('.btn-spinner');
const loginModal = document.getElementById('loginModal');
const userNameSpan = document.getElementById('userName');
const goHomeBtn = document.getElementById('goHomeBtn');
const toast = document.getElementById('toast');

// API Configuration
const API_BASE_URL = '/api';
const AUTH_ENDPOINTS = {
    LOGIN: `${API_BASE_URL}/auth/login`,
    REGISTER: `${API_BASE_URL}/auth/register`
};

// Storage keys
const STORAGE_KEYS = {
    TOKEN: 'cloudbakes_token',
    USER: 'cloudbakes_user',
    REMEMBERED_EMAIL: 'rememberedEmail',
    REDIRECT_URL: 'redirectAfterLogin'
};

// Toggle password visibility
if (togglePassword) {
    togglePassword.addEventListener('click', function () {
        const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
        passwordInput.setAttribute('type', type);
        this.classList.toggle('fa-eye');
        this.classList.toggle('fa-eye-slash');
    });
}

// Form validation
function validateForm() {
    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();
    let isValid = true;

    emailInput.style.borderColor = '#e0e0e0';
    passwordInput.style.borderColor = '#e0e0e0';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        emailInput.style.borderColor = '#ff4757';
        isValid = false;
        showToast('Please enter a valid email address', 'error');
    }

    if (!password || password.length < 6) {
        passwordInput.style.borderColor = '#ff4757';
        isValid = false;
        showToast('Password must be at least 6 characters', 'error');
    }

    return isValid;
}

// Toast notification system
function showToast(message, type = 'success') {
    toast.textContent = message;
    toast.className = 'toast show';

    if (type === 'error') {
        toast.style.background = '#ff4757';
    } else if (type === 'warning') {
        toast.style.background = '#ffa502';
    } else {
        toast.style.background = '#4CAF50';
    }

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Show login success modal
function showLoginSuccess(user) {
    userNameSpan.textContent = user.name;
    document.querySelector('.points').textContent = user.points || 0;

    loginModal.style.display = 'flex';

    setTimeout(() => {
        redirectAfterLogin();
    }, 3000);
}

// Handle redirection after login
function redirectAfterLogin() {
    const redirectUrl = localStorage.getItem(STORAGE_KEYS.REDIRECT_URL);

    if (redirectUrl) {
        localStorage.removeItem(STORAGE_KEYS.REDIRECT_URL);
        window.location.href = redirectUrl;
    } else {
        window.location.href = 'index.html';
    }
}

// Save user session
function saveUserSession(userData, rememberMe = false) {
    localStorage.removeItem('cloudbakes_cart');
    localStorage.removeItem('cloudbake_viewed_products');
    localStorage.setItem('cloudbakes_cart_user', userData._id || '');
    localStorage.setItem(STORAGE_KEYS.TOKEN, userData.token);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify({
        _id: userData._id,
        name: userData.name,
        email: userData.email,
        role: userData.role,
        points: userData.points || 0,
        phone: userData.phone || '',
        address: userData.address || '',
        city: userData.city || 'Kathmandu',
        postalCode: userData.postalCode || '44600',
        tier: userData.tier || 'Bronze'
    }));

    if (rememberMe) {
        localStorage.setItem(STORAGE_KEYS.REMEMBERED_EMAIL, userData.email);
    } else {
        localStorage.removeItem(STORAGE_KEYS.REMEMBERED_EMAIL);
    }

    if (window.Auth && typeof Auth.updateNavbar === 'function') {
        Auth.updateNavbar();
    }
}

// Main login handler
loginForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    if (!validateForm()) {
        return;
    }

    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();
    const rememberMe = document.getElementById('remember').checked;

    loginBtn.disabled = true;
    btnSpinner.style.display = 'block';

    try {
        const response = await fetch(AUTH_ENDPOINTS.LOGIN, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                email: email,
                password: password,
                rememberMe: rememberMe
            })
        });

        const data = await response.json();

        if (response.ok) {
            if (data.token) {
                saveUserSession(data, rememberMe);
                showToast('Login successful! Redirecting...');
                showLoginSuccess(data);
            } else {
                showToast('Login failed: Invalid server response', 'error');
            }
        } else if (response.status === 404) {
            showToast('User not found. Redirecting to registration...', 'warning');
            setTimeout(() => {
                window.location.href = 'register.html';
            }, 2000);
        } else {
            showToast(data.message || `Login failed (${response.status})`, 'error');
        }
    } catch (error) {
        console.error('Login error:', error);
        if (error.name === 'TypeError' && error.message.includes('fetch')) {
            showToast('Cannot connect to server. Please check your connection.', 'error');
        } else {
            showToast('An unexpected error occurred. Please try again.', 'error');
        }
    } finally {
        loginBtn.disabled = false;
        btnSpinner.style.display = 'none';
    }
});

// Go Home button handler
goHomeBtn.addEventListener('click', function () {
    redirectAfterLogin();
});

// Page load initialization
window.addEventListener('load', function () {
    const rememberedEmail = localStorage.getItem(STORAGE_KEYS.REMEMBERED_EMAIL);
    if (rememberedEmail) {
        emailInput.value = rememberedEmail;
        document.getElementById('remember').checked = true;
    }

    const features = document.querySelectorAll('.feature');
    features.forEach((feature, index) => {
        feature.style.animationDelay = `${index * 0.1}s`;
        feature.classList.add('animate-in');
    });
});
