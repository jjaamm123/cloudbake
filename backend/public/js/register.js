document.addEventListener('DOMContentLoaded', function() {
    const customerForm = document.getElementById('customerForm');
    const successModal = document.getElementById('successModal');
    const modalTitle = document.getElementById('modalTitle');
    const modalMessage = document.getElementById('modalMessage');
    const continueShoppingBtn = document.getElementById('continueShopping');
    const goToDashboardBtn = document.getElementById('goToDashboard');
    const toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);

    const togglePasswordBtns = document.querySelectorAll('.toggle-password');
    togglePasswordBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            const input = this.closest('.password-wrapper').querySelector('input');
            const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
            input.setAttribute('type', type);
            this.querySelector('i').classList.toggle('fa-eye');
            this.querySelector('i').classList.toggle('fa-eye-slash');
        });
    });

    const passwordInput = document.getElementById('password');
    const confirmPasswordInput = document.getElementById('confirmPassword');
    const strengthBar = document.querySelector('.strength-bar');
    const strengthText = document.querySelector('.strength-text');
    const passwordMatch = document.querySelector('.password-match');

    if (passwordInput) {
        passwordInput.addEventListener('input', function() {
            const password = this.value;
            let strength = 0;
            let color = '#ff4757';
            let text = 'Weak';
            
            if (password.length >= 8) strength++;
            if (/[A-Z]/.test(password)) strength++;
            if (/[0-9]/.test(password)) strength++;
            if (/[^A-Za-z0-9]/.test(password)) strength++;
            
            if (strength === 0) {
                color = '#ff4757';
                text = 'Weak';
            } else if (strength <= 2) {
                color = '#ffa502';
                text = 'Medium';
            } else {
                color = '#2ed573';
                text = 'Strong';
            }
            
            strengthBar.style.width = (strength * 25) + '%';
            strengthBar.style.backgroundColor = color;
            strengthText.textContent = text;
            strengthText.style.color = color;
            
            if (confirmPasswordInput.value) {
                checkPasswordMatch();
            }
        });
    }

    if (confirmPasswordInput) {
        confirmPasswordInput.addEventListener('input', checkPasswordMatch);
    }

    function checkPasswordMatch() {
        if (passwordInput.value === confirmPasswordInput.value && passwordInput.value !== '') {
            passwordMatch.classList.add('show');
        } else {
            passwordMatch.classList.remove('show');
        }
    }

    const emailInput = document.getElementById('email');
    if (emailInput) {
        emailInput.addEventListener('input', function() {
            const email = this.value;
            const validIcon = this.parentElement.querySelector('.valid-icon');
            const errorIcon = this.parentElement.querySelector('.error-icon');
            
            if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/.test(email)) {
                validIcon.style.display = 'inline';
                errorIcon.style.display = 'none';
                this.style.borderColor = '#4CAF50';
            } else if (email.length > 0) {
                validIcon.style.display = 'none';
                errorIcon.style.display = 'inline';
                this.style.borderColor = '#ff4757';
            } else {
                validIcon.style.display = 'none';
                errorIcon.style.display = 'none';
                this.style.borderColor = '#e0e0e0';
            }
        });
    }

    customerForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        if (!validateCustomerForm()) {
            showToast('Please fill all required fields correctly', 'error');
            return;
        }
        
        const formData = {
            firstName: document.getElementById('firstName').value.trim(),
            lastName: document.getElementById('lastName').value.trim(),
            email: document.getElementById('email').value.trim(),
            phone: document.getElementById('phone').value.trim()
        };
        
        await submitRegistration(formData);
    });

    // --- Real-time Validation Logic ---
    function showErrorMsg(inputElement, message) {
        const errorContainer = inputElement.closest('.form-group').querySelector('.error-msg');
        if (errorContainer) {
            errorContainer.textContent = message;
            errorContainer.style.display = 'block';
        }
        markInvalid(inputElement);
    }

    function clearErrorMsg(inputElement) {
        const errorContainer = inputElement.closest('.form-group').querySelector('.error-msg');
        if (errorContainer) {
            errorContainer.textContent = '';
            errorContainer.style.display = 'none';
        }
        markValid(inputElement);
    }

    function validateFirstName() {
        const firstName = document.getElementById('firstName');
        if (!firstName.value.trim()) {
            showErrorMsg(firstName, 'First name is required.');
            return false;
        }
        if (!/^[A-Za-z]+$/.test(firstName.value.trim())) {
            showErrorMsg(firstName, 'First name must contain letters only.');
            return false;
        }
        clearErrorMsg(firstName);
        return true;
    }

    function validateLastName() {
        const lastName = document.getElementById('lastName');
        if (!lastName.value.trim()) {
            showErrorMsg(lastName, 'Last name is required.');
            return false;
        }
        if (!/^[A-Za-z]+$/.test(lastName.value.trim())) {
            showErrorMsg(lastName, 'Last name must contain letters only.');
            return false;
        }
        clearErrorMsg(lastName);
        return true;
    }

    function validateEmail() {
        const email = document.getElementById('email');
        if (!email.value.trim()) {
            showErrorMsg(email, 'Email address is required.');
            return false;
        }
        if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/.test(email.value.trim())) {
            showErrorMsg(email, 'Please enter a valid email address.');
            return false;
        }
        clearErrorMsg(email);
        return true;
    }

    function validatePhone() {
        const phone = document.getElementById('phone');
        if (!phone.value.trim()) {
            showErrorMsg(phone, 'Phone number is required.');
            return false;
        }
        if (!/^\d{10}$/.test(phone.value.trim())) {
            showErrorMsg(phone, 'Please enter a valid 10-digit phone number.');
            return false;
        }
        clearErrorMsg(phone);
        return true;
    }

    function validatePassword() {
        const password = document.getElementById('password');
        if (!password.value) {
            showErrorMsg(password, 'Password is required.');
            return false;
        }
        if (password.value.length < 8) {
            showErrorMsg(password, 'Password must be at least 8 characters.');
            return false;
        }
        clearErrorMsg(password);
        return true;
    }

    // Attach Event Listeners
    const firstInput = document.getElementById('firstName');
    const lastInput = document.getElementById('lastName');
    const emailInp = document.getElementById('email');
    const passInput = document.getElementById('password');
    const phoneInp = document.getElementById('phone');

    if (firstInput) {
        firstInput.addEventListener('input', validateFirstName);
        firstInput.addEventListener('blur', validateFirstName);
    }
    if (lastInput) {
        lastInput.addEventListener('input', validateLastName);
        lastInput.addEventListener('blur', validateLastName);
    }
    if (emailInp) {
        emailInp.addEventListener('input', validateEmail);
        emailInp.addEventListener('blur', validateEmail);
    }
    if (passInput) {
        passInput.addEventListener('input', validatePassword);
        passInput.addEventListener('blur', validatePassword);
    }
    if (phoneInp) {
        phoneInp.addEventListener('input', validatePhone);
        phoneInp.addEventListener('blur', validatePhone);
    }

    function validateCustomerForm() {
        const isFirstNameValid = validateFirstName();
        const isLastNameValid = validateLastName();
        const isEmailValid = validateEmail();
        const isPhoneValid = validatePhone();
        const isPasswordValid = validatePassword();
        
        const confirmPassword = document.getElementById('confirmPassword');
        const terms = document.getElementById('terms');
        
        let isValid = isFirstNameValid && isLastNameValid && isEmailValid && isPhoneValid && isPasswordValid;
        
        if (document.getElementById('password').value !== confirmPassword.value) {
            markInvalid(confirmPassword);
            isValid = false;
        } else {
            markValid(confirmPassword);
        }
        
        if (!terms.checked) {
            showToast('Please confirm your registration details', 'error');
            isValid = false;
        }
        
        return isValid;
    }

    function markInvalid(element) {
        element.style.borderColor = '#ff4757';
        element.style.backgroundColor = '#fff5f5';
    }

    function markValid(element) {
        element.style.borderColor = '#4CAF50';
        element.style.backgroundColor = '#f8fff9';
    }

    async function submitRegistration(formData) {
        const submitBtn = document.querySelector('.btn-register:not([style*="display: none"])');
        const spinner = submitBtn.querySelector('.btn-spinner');
        
        // 1. Disable button to prevent double-clicks
        submitBtn.disabled = true;
        if (spinner) spinner.style.display = 'block';
        
        try {
            const payload = {
                name: `${formData.firstName} ${formData.lastName}`,
                email: formData.email,
                phone: formData.phone,
                password: document.getElementById('password').value
            };

            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const contentType = response.headers.get("content-type");
            if (!contentType || !contentType.includes("application/json")) {
                throw new Error("Server returned HTML instead of JSON. Check your API URL.");
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Registration failed');
            }

            if (data.token) {
                localStorage.removeItem('cloudbake_viewed_products');
                localStorage.setItem('cloudbakes_token', data.token);
                localStorage.setItem('cloudbakes_user', JSON.stringify({
                    _id: data._id,
                    name: data.name,
                    email: data.email,
                    phone: data.phone || '',
                    role: data.role,
                    points: data.points,
                    tier: data.tier
                }));
            }
            
            showSuccessModal(data);

        } catch (error) {
            console.error('Registration Error:', error);
            showToast(error.message, 'error');
        } finally {
            submitBtn.disabled = false;
            if (spinner) spinner.style.display = 'none';
        }
    }

    function showSuccessModal(user) {
        modalTitle.textContent = 'Welcome to CloudBake!';
        modalMessage.textContent = `Hi ${user.name.split(' ')[0]}! Your account has been created successfully.`;
        if (document.querySelector('.points')) {
            document.querySelector('.points').textContent = user.points ?? 10;
        }
        successModal.style.display = 'flex';
    }

    continueShoppingBtn.addEventListener('click', function() {
        successModal.style.display = 'none';
        window.location.href = 'index.html';
    });

    goToDashboardBtn.addEventListener('click', function() {
        successModal.style.display = 'none';
        window.location.href = 'account.html';
    });

    function showToast(message, type = 'info') {
        toast.textContent = message;
        toast.className = 'toast';
        
        if (type === 'error') {
            toast.style.background = '#ff4757';
        } else if (type === 'success') {
            toast.style.background = '#2ed573';
        } else {
            toast.style.background = '#3742fa';
        }
        
        toast.classList.add('show');
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // Only inject styles once if it doesn't exist
    if (!document.getElementById('toast-styles')) {
        const style = document.createElement('style');
        style.id = 'toast-styles';
        style.textContent = `
            .toast {
                position: fixed;
                bottom: 30px;
                right: 30px;
                background: #3742fa;
                color: white;
                padding: 1rem 2rem;
                border-radius: 10px;
                box-shadow: 0 5px 15px rgba(0,0,0,0.2);
                transform: translateY(100px);
                opacity: 0;
                transition: all 0.3s ease;
                z-index: 1000;
                font-weight: 500;
            }
            
            .toast.show {
                transform: translateY(0);
                opacity: 1;
            }
        `;
        document.head.appendChild(style);
    }

    window.addEventListener('click', function(e) {
        if (e.target === successModal) {
            successModal.style.display = 'none';
        }
    });
});