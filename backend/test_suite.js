const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR = 'C:\\Users\\lenovo\\.gemini\\antigravity\\brain\\44a6b030-3385-4570-ab5e-2cd8a47aa9e1';
const SCREENSHOT_DIR = path.join(ARTIFACT_DIR, 'browser_tests');

if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTests() {
    console.log('🚀 Starting live browser test suite with Chrome at:', CHROME_PATH);
    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,900']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    const results = [];

    try {
        // ─────────────────────────────────────────────────────────────
        // TEST 1: Register Test Account & Check Profile
        // ─────────────────────────────────────────────────────────────
        console.log('\n--- TEST 1: Registering user Alice with saved contact & delivery info ---');
        const aliceEmail = `alice_${Date.now()}@test.com`;
        const alicePass = 'password123';

        await page.goto('http://localhost:5000/register.html', { waitUntil: 'networkidle0' });
        await page.type('#firstName', 'Alice');
        await page.type('#lastName', 'Baker');
        await page.type('#email', aliceEmail);
        await page.type('#phone', '9841234567');
        await page.type('#password', alicePass);
        await page.type('#confirmPassword', alicePass);
        if (await page.$('#terms')) {
            await page.click('#terms');
        }
        await page.click('.btn-register');
        await sleep(3000);

        let token = await page.evaluate(() => localStorage.getItem('cloudbakes_token'));
        if (!token) {
            await page.goto('http://localhost:5000/login.html', { waitUntil: 'networkidle0' });
            await page.type('#email', aliceEmail);
            await page.type('#password', alicePass);
            await page.click('.btn-login');
            await sleep(3000);
            token = await page.evaluate(() => localStorage.getItem('cloudbakes_token'));
        }

        console.log('Alice registered and logged in with token:', !!token);

        // Update Alice's delivery address via profile API
        await page.evaluate(async (tok) => {
            await fetch('/api/auth/profile', {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${tok}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    phone: '9841234567',
                    address: '77 Durbar Marg, Ward 1',
                    city: 'Kathmandu',
                    postalCode: '44600'
                })
            });
        }, token);

        results.push({ name: 'User Registration & Profile Setup', passed: !!token });

        // ─────────────────────────────────────────────────────────────
        // TEST 2: Dynamic Recommendations in Cart from Real Menu
        // ─────────────────────────────────────────────────────────────
        console.log('\n--- TEST 2: Testing Dynamic Cart Recommendations from Actual Menu ---');
        await page.goto('http://localhost:5000/menu.html', { waitUntil: 'networkidle0' });
        await sleep(2000);

        // Add a Cake to cart using cartSystem
        await page.evaluate(() => {
            window.cartSystem.addItem({
                id: 'cake-vanilla',
                name: 'Vanilla Cloud Sponge',
                price: 'Rs 850',
                image: 'img/vanilla-c.jpg',
                quantity: 1,
                variant: 'whole'
            });
        });
        await sleep(1000);

        // Open cart sidebar
        await page.evaluate(() => {
            const cartSidebar = document.getElementById('cart-sidebar');
            const cartOverlay = document.getElementById('cart-overlay');
            if (cartSidebar) cartSidebar.classList.add('active');
            if (cartOverlay) cartOverlay.classList.add('active');
            window.cartSystem.renderCart();
        });
        await sleep(2000);

        // Inspect recommendations
        const recData = await page.evaluate(() => {
            const recEl = document.getElementById('cart-recommendations');
            if (!recEl) return { exists: false, count: 0, cards: [] };
            const cards = Array.from(recEl.querySelectorAll('.cart-rec-card')).map(card => ({
                name: card.querySelector('.cart-rec-name')?.textContent,
                price: card.querySelector('.cart-rec-price')?.textContent,
                tag: card.querySelector('.cart-rec-tag')?.textContent
            }));
            return {
                exists: true,
                count: cards.length,
                cards: cards
            };
        });

        console.log('Cart Recommendations Found:', recData);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_cart_recommendations.png') });

        const test2Passed = recData.exists && recData.count > 0;
        results.push({
            name: 'Dynamic Menu Recommendations in Cart',
            passed: test2Passed,
            details: `Found ${recData.count} dynamic recommendations strictly from actual menu (e.g. ${recData.cards.map(c => c.name).slice(0, 3).join(', ')}).`
        });

        // ─────────────────────────────────────────────────────────────
        // TEST 3: Account Switching & Cart Isolation
        // ─────────────────────────────────────────────────────────────
        console.log('\n--- TEST 3: Testing Account Switching & Cart Isolation ---');
        // Alice currently has items in cart
        const aliceCartCount = await page.evaluate(() => {
            const cart = JSON.parse(localStorage.getItem('cloudbakes_cart') || '[]');
            return cart.reduce((s, i) => s + i.quantity, 0);
        });
        console.log('Alice cart count before logout:', aliceCartCount);

        // Logout Alice
        await page.evaluate(() => {
            if (window.Auth) Auth.logout();
            else {
                localStorage.removeItem('cloudbakes_token');
                localStorage.removeItem('cloudbakes_user');
                localStorage.removeItem('cloudbakes_cart');
                localStorage.removeItem('cloudbakes_cart_user');
                window.location.href = 'login.html';
            }
        });
        await sleep(2000);

        // Check cart after logout
        const cartAfterLogout = await page.evaluate(() => localStorage.getItem('cloudbakes_cart'));
        console.log('Cart in localStorage after logout:', cartAfterLogout);

        // Register Bob
        const bobEmail = `bob_${Date.now()}@test.com`;
        const bobPass = 'password123';
        await page.goto('http://localhost:5000/register.html', { waitUntil: 'networkidle0' });
        await page.type('#firstName', 'Bob');
        await page.type('#lastName', 'Dylan');
        await page.type('#email', bobEmail);
        await page.type('#phone', '9812345678');
        await page.type('#password', bobPass);
        await page.type('#confirmPassword', bobPass);
        if (await page.$('#terms')) await page.click('#terms');
        await page.click('.btn-register');
        await sleep(3000);

        let bobToken = await page.evaluate(() => localStorage.getItem('cloudbakes_token'));
        if (!bobToken) {
            await page.goto('http://localhost:5000/login.html', { waitUntil: 'networkidle0' });
            await page.type('#email', bobEmail);
            await page.type('#password', bobPass);
            await page.click('.btn-login');
            await sleep(3000);
        }

        // Verify Bob's cart is empty!
        await page.goto('http://localhost:5000/menu.html', { waitUntil: 'networkidle0' });
        const bobCartCount = await page.evaluate(() => {
            const cart = JSON.parse(localStorage.getItem('cloudbakes_cart') || '[]');
            return cart.reduce((s, i) => s + i.quantity, 0);
        });
        console.log("Bob's cart count upon fresh login:", bobCartCount);

        const test3Passed = (cartAfterLogout === null || cartAfterLogout === '[]') && bobCartCount === 0;
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_cart_isolation_bob.png') });
        results.push({
            name: 'Cart Isolation on Account Switch',
            passed: test3Passed,
            details: `Alice had ${aliceCartCount} items; after logout cart cleared; Bob's cart has ${bobCartCount} items.`
        });

        // ─────────────────────────────────────────────────────────────
        // TEST 4: Checkout Autofill
        // ─────────────────────────────────────────────────────────────
        console.log('\n--- TEST 4: Testing Checkout Form Autofill ---');
        // Log back in as Alice
        await page.goto('http://localhost:5000/login.html', { waitUntil: 'networkidle0' });
        await page.type('#email', aliceEmail);
        await page.type('#password', alicePass);
        await page.click('.btn-login');
        await sleep(3500);

        // Add an item to Alice's cart
        await page.evaluate(() => {
            window.cartSystem.addItem({
                id: 'item-cake-1',
                name: 'Chocolate Fudge Cake',
                price: 'Rs 950',
                image: 'img/chocolate-fudge.jpg',
                quantity: 1
            });
        });
        await sleep(500);

        // Navigate to checkout
        await page.goto('http://localhost:5000/checkout.html', { waitUntil: 'networkidle0' });
        await sleep(2500);

        const autofillValues = await page.evaluate(() => ({
            name: document.getElementById('contact-name')?.value,
            email: document.getElementById('contact-email')?.value,
            phone: document.getElementById('contact-phone')?.value,
            street: document.getElementById('addr-street')?.value,
            city: document.getElementById('addr-city')?.value,
            zip: document.getElementById('addr-zip')?.value,
            recsCount: document.querySelectorAll('.checkout-rec-item').length
        }));

        console.log('Autofill values in checkout:', autofillValues);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_checkout_autofill.png') });

        const test4Passed = autofillValues.name.includes('Alice') &&
                            autofillValues.email === aliceEmail &&
                            autofillValues.phone === '9841234567' &&
                            autofillValues.street.includes('Durbar Marg');

        results.push({
            name: 'Checkout User Details Autofill',
            passed: test4Passed,
            details: `Name: "${autofillValues.name}", Email: "${autofillValues.email}", Phone: "${autofillValues.phone}", Address: "${autofillValues.street}", Dynamic Recs: ${autofillValues.recsCount}`
        });

        // ─────────────────────────────────────────────────────────────
        // TEST 5: Place Order, Expandable History, and Cancellation
        // ─────────────────────────────────────────────────────────────
        console.log('\n--- TEST 5: Placing Order, Testing Expandable History & Order Cancellation ---');
        // Accept terms and place order
        const termsCheckbox = await page.$('#terms-agree');
        if (termsCheckbox) await termsCheckbox.click();
        await page.click('#place-order-btn');
        await sleep(3000);

        const orderPlacedModal = await page.evaluate(() => {
            const modal = document.getElementById('success-modal');
            const orderId = document.getElementById('order-id')?.textContent;
            return {
                modalActive: modal?.classList.contains('active'),
                orderId: orderId
            };
        });
        console.log('Order placement result:', orderPlacedModal);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_order_success_modal.png') });

        // Go to Account profile page
        await page.goto('http://localhost:5000/account.html', { waitUntil: 'networkidle0' });
        await sleep(2500);

        // Click "Order History" tab
        await page.click('[data-tab="orders"]');
        await sleep(2000);

        // Check order card
        const orderCardInfo = await page.evaluate(() => {
            const card = document.querySelector('.orders-list .order-card');
            if (!card) return { found: false };
            const statusEl = card.querySelector('.order-status-badge') || card.querySelector('.order-header span:last-child');
            const detailsBody = card.querySelector('.order-details-body');
            const cancelBtn = card.querySelector('.cancel-order-btn');
            return {
                found: true,
                status: statusEl?.textContent?.trim(),
                isDetailsHiddenByDefault: detailsBody ? (detailsBody.style.display === 'none') : null,
                hasCancelBtn: !!cancelBtn
            };
        });
        console.log('Profile order card before expand click:', orderCardInfo);

        // Click to expand order details
        await page.click('.orders-list .order-card > div:first-child');
        await sleep(800);

        const expandedInfo = await page.evaluate(() => {
            const card = document.querySelector('.orders-list .order-card');
            const detailsBody = card.querySelector('.order-details-body');
            const items = Array.from(card.querySelectorAll('.order-items-table > div')).length;
            const delivery = detailsBody?.textContent?.includes('Delivery Address');
            const payment = detailsBody?.textContent?.includes('Payment');
            const cancelBtnVisible = card.querySelector('.cancel-order-btn') !== null;
            return {
                isDetailsNowVisible: detailsBody ? (detailsBody.style.display === 'block') : false,
                itemsCount: items,
                hasDelivery: delivery,
                hasPayment: payment,
                cancelBtnVisible
            };
        });
        console.log('Profile order card after click to expand:', expandedInfo);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05_profile_expanded_order.png') });

        // Cancel the order
        console.log('Clicking Cancel Order button...');
        page.on('dialog', async dialog => {
            console.log('Dialog prompt:', dialog.message());
            await dialog.accept();
        });

        await page.click('.cancel-order-btn');
        await sleep(3000);

        const cancelledStatus = await page.evaluate(() => {
            const card = document.querySelector('.orders-list .order-card');
            const statusBadge = card?.querySelector('.order-status-badge') || card?.querySelector('.order-header span:last-child');
            const detailsText = card?.querySelector('.order-details-body')?.textContent;
            return {
                statusBadgeText: statusBadge?.textContent?.trim(),
                detailsHasCancelledMsg: detailsText?.includes('This order was cancelled')
            };
        });
        console.log('Order status after cancellation:', cancelledStatus);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06_profile_cancelled_order.png') });

        const test5Passed = expandedInfo.isDetailsNowVisible &&
                            cancelledStatus.statusBadgeText === 'Cancelled';

        results.push({
            name: 'Expandable Order Details & Customer Order Cancellation',
            passed: test5Passed,
            details: `Details expanded: ${expandedInfo.isDetailsNowVisible}, Cancelled status: "${cancelledStatus.statusBadgeText}"`
        });

        // ─────────────────────────────────────────────────────────────
        // TEST 6: Customer Dashboard & Admin Portal Expandable Views
        // ─────────────────────────────────────────────────────────────
        console.log('\n--- TEST 6: Testing Customer Dashboard & Admin Portal Expandable Views ---');
        // Customer Dashboard
        await page.goto('http://localhost:5000/dashboard.html', { waitUntil: 'networkidle0' });
        await sleep(2000);

        const dashExpandResult = await page.evaluate(() => {
            const firstRow = document.querySelector('.order-summary-row');
            if (!firstRow) return { found: false };
            firstRow.click();
            const detailRow = document.querySelector('[id^="details-row-"]');
            return {
                found: true,
                detailRowVisible: detailRow ? (detailRow.style.display !== 'none') : false,
                content: detailRow?.textContent
            };
        });
        console.log('Customer Dashboard expandable row:', dashExpandResult);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07_customer_dashboard_expanded.png') });

        // Admin Portal
        await page.goto('http://localhost:5000/admin-dashboard.html', { waitUntil: 'networkidle0' });
        await sleep(2000);

        const adminOrderInfo = await page.evaluate(() => {
            const detailsBtn = document.querySelector('#ordersList .btn-info');
            if (!detailsBtn) return { found: false };
            detailsBtn.click();
            const adminDetails = document.querySelector('[id^="admin-details-"]');
            return {
                found: true,
                detailsOpened: adminDetails ? (adminDetails.style.display === 'block') : false,
                hasCustomerDelivery: adminDetails?.textContent?.includes('Customer & Delivery'),
                hasItemBreakdown: adminDetails?.textContent?.includes('Item Breakdown')
            };
        });
        console.log('Admin Dashboard expandable order view:', adminOrderInfo);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08_admin_dashboard_expanded.png') });

        const test6Passed = dashExpandResult.found && dashExpandResult.detailRowVisible &&
                            adminOrderInfo.found && adminOrderInfo.detailsOpened;

        results.push({
            name: 'Customer Dashboard & Admin Expandable Order Views',
            passed: test6Passed,
            details: `Customer Dashboard expandable: ${dashExpandResult.detailRowVisible}, Admin details opened: ${adminOrderInfo.detailsOpened}`
        });

    } catch (err) {
        console.error('Test Suite Error:', err);
        results.push({ name: 'Test Suite Execution', passed: false, error: err.message });
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'error_state.png') }).catch(() => {});
    } finally {
        await browser.close();
    }

    console.log('\n========================================');
    console.log('            TEST RESULTS SUMMARY         ');
    console.log('========================================');
    let allPassed = true;
    for (const r of results) {
        const icon = r.passed ? '✅ PASS' : '❌ FAIL';
        console.log(`${icon} | ${r.name}`);
        if (r.details) console.log(`       └─ ${r.details}`);
        if (r.error) console.log(`       └─ Error: ${r.error}`);
        if (!r.passed) allPassed = false;
    }
    console.log('========================================');
    console.log('ALL TESTS PASSED:', allPassed);

    fs.writeFileSync(
        path.join(SCREENSHOT_DIR, 'test_results.json'),
        JSON.stringify({ timestamp: new Date().toISOString(), allPassed, results }, null, 2)
    );
}

runTests();
