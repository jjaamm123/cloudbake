document.addEventListener('DOMContentLoaded', function () {

    /* ============================================================
       STATE
    ============================================================ */
    let currentStep = 1;
    const MAX_STEP = 5;

    function createInitialOrder() {
        return {
            base: null,
            size: { inches: '8', price: 500 },
            tiers: { count: 1, price: 0 },
            fillings: [],
            layers: { count: 2, price: 0 },
            icing: null,
            extras: [],
            occasion: '',
            eventDate: '',
            guestCount: '',
            colorTheme: '',
            venueType: '',
            specialRequest: '',
            uploadedImage: null,
            total: 0
        };
    }

    let order = createInitialOrder();

    /* ============================================================
       DOM REFERENCES
    ============================================================ */
    const stepSections      = document.querySelectorAll('.option-section');
    const prevBtn           = document.getElementById('prev-step');
    const nextBtn           = document.getElementById('next-step');
    const submitBtn         = document.getElementById('submit-order');
    const clearBtn          = document.getElementById('clear-all');
    const currentTotalEl    = document.getElementById('current-total');
    const progressBar       = document.getElementById('progress-bar');

    // Unified summary items
    const summaryBase       = document.getElementById('summary-base');
    const summarySizeTiers  = document.getElementById('summary-size-tiers');
    const summaryFilling    = document.getElementById('summary-filling');
    const summaryIcing      = document.getElementById('summary-icing');
    const summaryExtras     = document.getElementById('summary-extras');
    const summaryEvent      = document.getElementById('summary-event');

    // Breakdown spans
    const baseSubtotalEl    = document.getElementById('base-subtotal');
    const sizeUpgradeEl     = document.getElementById('size-upgrade');
    const tierUpgradeEl     = document.getElementById('tier-upgrade');
    const layersUpgradeEl   = document.getElementById('layers-upgrade');
    const extrasSubtotalEl  = document.getElementById('extras-subtotal');
    const taxEl             = document.getElementById('tax');
    const finalTotalEl      = document.getElementById('final-total');

    // Step 5 fields (Event details, requests & inspiration image)
    const occasionInput     = document.getElementById('occasion');
    const eventDateInput    = document.getElementById('event-date');
    const guestCountInput   = document.getElementById('guest-count');
    const colorThemeInput   = document.getElementById('color-theme');
    const venueTypeInput    = document.getElementById('venue-type');
    const specialRequest    = document.getElementById('special-request');
    const uploadArea        = document.getElementById('upload-area');
    const imageUpload       = document.getElementById('image-upload');
    const previewContainer  = document.getElementById('preview-container');

    // Modal
    const successModal      = document.getElementById('success-modal');
    const modalClose        = document.querySelector('.modal-close');
    const newDesignBtn      = document.getElementById('new-design');
    const goHomeBtn         = document.getElementById('go-home');
    const orderIdEl         = document.getElementById('order-id');
    const modalTitle        = document.getElementById('modal-title');
    const modalMessage      = document.getElementById('modal-message');

    /* ============================================================
       INIT
    ============================================================ */
    init();

    function init() {
        if (eventDateInput) {
            const today = new Date().toISOString().split('T')[0];
            eventDateInput.setAttribute('min', today);
        }
        loadDraft();
        setupEventListeners();
        updateStepDisplay();
        calculateTotal();
        updateSummary();
    }

    /* ============================================================
       EVENT LISTENERS
    ============================================================ */
    function setupEventListeners() {
        prevBtn.addEventListener('click', goToPreviousStep);
        nextBtn.addEventListener('click', goToNextStep);
        submitBtn.addEventListener('click', submitOrder);

        // Option cards (click anywhere on card or button)
        document.querySelectorAll('.option-card').forEach(card => {
            card.addEventListener('click', handleOptionSelect);
        });

        // Size, layer & tier buttons
        document.querySelectorAll('.size-btn').forEach(btn => {
            btn.addEventListener('click', handleSizeSelect);
        });
        document.querySelectorAll('.layer-btn').forEach(btn => {
            btn.addEventListener('click', handleLayerSelect);
        });
        document.querySelectorAll('.tier-btn').forEach(btn => {
            btn.addEventListener('click', handleTierSelect);
        });

        // Step 5 fields: event details & requests
        if (occasionInput) {
            occasionInput.addEventListener('change', function () {
                order.occasion = this.value;
                updateSummary();
            });
        }
        if (eventDateInput) {
            eventDateInput.addEventListener('change', function () {
                order.eventDate = this.value;
                updateSummary();
            });
        }
        if (guestCountInput) {
            guestCountInput.addEventListener('change', function () {
                order.guestCount = this.value;
                updateSummary();
            });
        }
        if (colorThemeInput) {
            colorThemeInput.addEventListener('input', function () {
                order.colorTheme = this.value;
            });
        }
        if (venueTypeInput) {
            venueTypeInput.addEventListener('change', function () {
                order.venueType = this.value;
            });
        }
        if (specialRequest) {
            specialRequest.addEventListener('input', function () {
                order.specialRequest = this.value;
            });
        }

        // Inspiration image upload
        if (uploadArea) {
            uploadArea.addEventListener('click', () => imageUpload.click());
            uploadArea.addEventListener('dragover', handleDragOver);
            uploadArea.addEventListener('dragleave', handleDragLeave);
            uploadArea.addEventListener('drop', handleDrop);
        }
        if (imageUpload) {
            imageUpload.addEventListener('change', e => {
                if (e.target.files[0]) handleFile(e.target.files[0]);
            });
        }

        if (clearBtn) clearBtn.addEventListener('click', clearAllSelections);

        modalClose.addEventListener('click', closeModal);
        newDesignBtn.addEventListener('click', resetForm);
        goHomeBtn.addEventListener('click', () => window.location.href = 'index.html');

        successModal.addEventListener('click', function (e) {
            if (e.target === this) closeModal();
        });
    }

    /* ============================================================
       STEP NAVIGATION
    ============================================================ */
    function goToPreviousStep() {
        if (currentStep > 1) {
            currentStep--;
            updateStepDisplay();
        }
    }

    function goToNextStep() {
        if (validateCurrentStep()) {
            if (currentStep < MAX_STEP) {
                currentStep++;
                updateStepDisplay();
            }
        } else {
            showNotification('Please complete this step before proceeding.', 'warning');
        }
    }

    function validateCurrentStep() {
        switch (currentStep) {
            case 1: return order.base !== null;
            case 2: return order.fillings.length > 0;
            case 3: return order.icing !== null;
            case 4: return true; // decorations optional
            case 5: return true; // event details, requests & image optional
            default: return true;
        }
    }

    function updateStepDisplay() {
        stepSections.forEach(section => section.classList.remove('active'));

        const target = document.querySelector(`.option-section[data-step="${currentStep}"]`);
        if (target) target.classList.add('active');

        updateProgressSteps();

        prevBtn.style.display   = currentStep === 1        ? 'none' : 'flex';
        nextBtn.style.display   = currentStep === MAX_STEP ? 'none' : 'flex';
        submitBtn.style.display = currentStep === MAX_STEP ? 'flex' : 'none';

        document.querySelector('.custom-options').scrollTop = 0;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function updateProgressSteps() {
        if (!progressBar) return;
        progressBar.querySelectorAll('.progress-step').forEach(step => {
            const num = parseInt(step.dataset.step, 10);
            step.classList.remove('active', 'completed');
            if (num < currentStep)        step.classList.add('completed');
            else if (num === currentStep) step.classList.add('active');
        });
    }

    /* ============================================================
       OPTION SELECTION HANDLER
    ============================================================ */
    function handleOptionSelect(e) {
        const card = e.currentTarget;
        if (!card) return;

        const optionType  = card.dataset.option;
        const optionValue = card.dataset.value;
        const optionPrice = parseFloat(card.dataset.price);

        const singleSelect = ['base', 'icing'];

        if (singleSelect.includes(optionType)) {
            document.querySelectorAll(`[data-option="${optionType}"]`).forEach(c => {
                c.classList.remove('selected');
                const btn = c.querySelector('.select-btn');
                if (btn) {
                    btn.textContent = 'Select';
                    btn.classList.remove('selected');
                }
            });
        }

        const btn = card.querySelector('.select-btn');
        const item = {
            name:  card.querySelector('h3').textContent,
            value: optionValue,
            price: optionPrice
        };

        switch (optionType) {
            case 'base':
                order.base = item;
                markCardSelected(card, btn, true);
                break;

            case 'filling': {
                const idx = order.fillings.findIndex(f => f.value === optionValue);
                if (idx > -1) {
                    order.fillings.splice(idx, 1);
                    markCardSelected(card, btn, false);
                } else if (order.fillings.length < 2) {
                    order.fillings.push(item);
                    markCardSelected(card, btn, true);
                } else {
                    showNotification('You can select up to 2 fillings only', 'warning');
                    return;
                }
                break;
            }

            case 'icing':
                order.icing = item;
                markCardSelected(card, btn, true);
                break;

            case 'extra': {
                const idx = order.extras.findIndex(ex => ex.value === optionValue);
                if (idx > -1) {
                    order.extras.splice(idx, 1);
                    markCardSelected(card, btn, false);
                } else {
                    order.extras.push(item);
                    markCardSelected(card, btn, true);
                }
                break;
            }
        }

        calculateTotal();
        updateSummary();
    }

    function markCardSelected(card, btn, selected) {
        card.classList.toggle('selected', selected);
        if (btn) {
            btn.textContent = selected ? 'Selected ✓' : 'Select';
            btn.classList.toggle('selected', selected);
        }
    }

    /* ============================================================
       SIZE / LAYER / TIER HANDLERS
    ============================================================ */
    function handleSizeSelect(e) {
        const btn = e.target.closest('.size-btn');
        if (!btn) return;
        document.querySelectorAll('.size-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        order.size = { inches: btn.dataset.size, price: parseFloat(btn.dataset.price) };
        calculateTotal();
        updateSummary();
    }

    function handleLayerSelect(e) {
        const btn = e.target.closest('.layer-btn');
        if (!btn) return;
        document.querySelectorAll('.layer-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        order.layers = { count: parseInt(btn.dataset.layers, 10), price: parseFloat(btn.dataset.price) };
        calculateTotal();
        updateSummary();
    }

    function handleTierSelect(e) {
        const btn = e.target.closest('.tier-btn');
        if (!btn) return;
        document.querySelectorAll('.tier-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        order.tiers = { count: parseInt(btn.dataset.tiers, 10), price: parseFloat(btn.dataset.price) };
        calculateTotal();
        updateSummary();
    }

    /* ============================================================
       CALCULATE TOTAL
    ============================================================ */
    function calculateTotal() {
        const fillingsSum = order.fillings.reduce((s, f) => s + f.price, 0);
        const extrasSum   = order.extras.reduce((s, ex) => s + ex.price, 0);

        const baseParts     = (order.base ? order.base.price : 0) + fillingsSum + (order.icing ? order.icing.price : 0);
        const sizeUpgrade   = order.size.price;
        const tierUpgrade   = order.tiers.price;
        const layersUpgrade = order.layers.price;

        const subtotal = baseParts + sizeUpgrade + tierUpgrade + layersUpgrade + extrasSum;
        const tax      = subtotal * 0.08;
        const total    = subtotal + tax;

        order.total = total;

        if (baseSubtotalEl)   baseSubtotalEl.textContent   = `Rs ${baseParts.toFixed(0)}`;
        if (sizeUpgradeEl)    sizeUpgradeEl.textContent    = `Rs ${sizeUpgrade.toFixed(0)}`;
        if (tierUpgradeEl)    tierUpgradeEl.textContent    = `Rs ${tierUpgrade.toFixed(0)}`;
        if (layersUpgradeEl)  layersUpgradeEl.textContent  = `Rs ${layersUpgrade.toFixed(0)}`;
        if (extrasSubtotalEl) extrasSubtotalEl.textContent = `Rs ${extrasSum.toFixed(0)}`;
        if (taxEl)            taxEl.textContent            = `Rs ${tax.toFixed(0)}`;
        if (finalTotalEl)     finalTotalEl.textContent     = `Rs ${total.toFixed(0)}`;
        if (currentTotalEl)   currentTotalEl.textContent   = `Rs ${total.toFixed(0)}`;
    }

    /* ============================================================
       UPDATE SUMMARY SIDEBAR
    ============================================================ */
    function updateSummary() {
        setSummaryItem(summaryBase, order.base);

        if (summarySizeTiers) {
            const valEl   = summarySizeTiers.querySelector('.summary-value');
            const priceEl = summarySizeTiers.querySelector('.summary-price');
            const tierLabel = `${order.tiers.count} Tier${order.tiers.count > 1 ? 's' : ''}`;
            const sizeTiersPrice = order.size.price + order.tiers.price;
            valEl.textContent = `${order.size.inches}", ${tierLabel}`;
            valEl.classList.remove('is-empty');
            priceEl.textContent = sizeTiersPrice > 0 ? `Rs ${sizeTiersPrice.toFixed(0)}` : 'Included';
        }

        if (order.fillings.length > 0) {
            const names = order.fillings.map(f => f.name).join(', ') + ` (${order.layers.count} Layers)`;
            const price = order.fillings.reduce((s, f) => s + f.price, 0) + order.layers.price;
            setSummaryItem(summaryFilling, { name: names, price });
        } else {
            const emptyLayers = order.layers.price > 0
                ? { name: `${order.layers.count} Layers (select fillings)`, price: order.layers.price }
                : null;
            setSummaryItem(summaryFilling, emptyLayers, `No selection yet (${order.layers.count} Layers)`);
        }

        setSummaryItem(summaryIcing, order.icing);

        if (order.extras.length > 0) {
            const names = order.extras.map(e => e.name).join(', ');
            const price = order.extras.reduce((s, e) => s + e.price, 0);
            setSummaryItem(summaryExtras, { name: names, price });
        } else {
            setSummaryItem(summaryExtras, null, 'None selected (optional)');
        }

        if (summaryEvent) {
            const eventBits = [];
            if (order.occasion)   eventBits.push(order.occasion);
            if (order.eventDate)  eventBits.push(order.eventDate);
            if (order.guestCount) eventBits.push(`${order.guestCount} guests`);
            if (eventBits.length > 0) {
                summaryEvent.style.display = 'flex';
                const valEl = summaryEvent.querySelector('.summary-value');
                valEl.textContent = eventBits.join(' • ');
                valEl.classList.remove('is-empty');
            } else {
                summaryEvent.style.display = 'none';
            }
        }
    }

    function setSummaryItem(el, data, emptyText = 'No selection yet') {
        if (!el) return;
        const valueEl = el.querySelector('.summary-value');
        const priceEl = el.querySelector('.summary-price');

        if (data) {
            if (valueEl) {
                valueEl.textContent = data.name;
                valueEl.classList.remove('is-empty');
            }
            if (priceEl) priceEl.textContent = `Rs ${data.price.toFixed(0)}`;
        } else {
            if (valueEl) {
                valueEl.textContent = emptyText;
                valueEl.classList.add('is-empty');
            }
            if (priceEl) priceEl.textContent = 'Rs 0';
        }
    }

    /* ============================================================
       IMAGE UPLOAD
    ============================================================ */
    function handleDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.style.borderColor = 'var(--primary)';
        e.currentTarget.style.background  = 'rgba(156, 136, 255, 0.1)';
    }

    function handleDragLeave(e) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.style.borderColor = '';
        e.currentTarget.style.background  = '';
    }

    function handleDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.style.borderColor = '';
        e.currentTarget.style.background  = '';
        const files = e.dataTransfer.files;
        if (files.length > 0) handleFile(files[0]);
    }

    function handleFile(file) {
        if (file.size > 5 * 1024 * 1024) {
            showNotification('File size must be less than 5MB', 'error');
            return;
        }
        if (!file.type.match('image.*')) {
            showNotification('Please upload an image file', 'error');
            return;
        }
        const reader = new FileReader();
        reader.onload = function (e) {
            if (previewContainer) {
                previewContainer.innerHTML = `
                    <img src="${e.target.result}" alt="Uploaded image">
                    <button type="button" class="remove-image" aria-label="Remove image">
                        <i class="fas fa-times"></i>
                    </button>
                `;
                previewContainer.style.display = 'inline-block';
                const removeBtn = previewContainer.querySelector('.remove-image');
                if (removeBtn) removeBtn.addEventListener('click', removeUploadedImage);
            }
            order.uploadedImage = { name: file.name, type: file.type, data: e.target.result };
            showNotification('Image uploaded successfully!', 'success');
        };
        reader.readAsDataURL(file);
    }

    function removeUploadedImage() {
        if (previewContainer) {
            previewContainer.innerHTML = '';
            previewContainer.style.display = 'none';
        }
        order.uploadedImage = null;
        if (imageUpload) imageUpload.value = '';
    }

    /* ============================================================
       CLEAR / LOAD DRAFT
    ============================================================ */
    function clearAllSelections(skipConfirm = false) {
        if (!skipConfirm && !confirm('Are you sure you want to clear all selections? This cannot be undone.')) {
            return;
        }

        order = createInitialOrder();

        document.querySelectorAll('.option-card').forEach(card => {
            markCardSelected(card, card.querySelector('.select-btn'), false);
        });

        document.querySelectorAll('.size-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.size === '8');
        });
        document.querySelectorAll('.layer-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.layers === '2');
        });
        document.querySelectorAll('.tier-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.tiers === '1');
        });

        if (occasionInput)   occasionInput.value   = '';
        if (eventDateInput)  eventDateInput.value  = '';
        if (guestCountInput) guestCountInput.value = '';
        if (colorThemeInput) colorThemeInput.value = '';
        if (venueTypeInput)  venueTypeInput.value  = '';
        if (specialRequest)  specialRequest.value  = '';

        removeUploadedImage();

        calculateTotal();
        updateSummary();
        if (!skipConfirm) {
            showNotification('All selections cleared!', 'info');
        }
    }

    function loadDraft() {
        const saved = localStorage.getItem('cloudbake_draft');
        if (!saved) return;
        try {
            const draft = JSON.parse(saved);
            if (!confirm('We found a saved draft. Would you like to load it?')) return;

            // Map any legacy draft keys cleanly into unified state
            const resolvedBase   = draft.base || (draft.spBase ? { ...draft.spBase, value: draft.spBase.value.replace(/^sp-/, '') } : null);
            const resolvedIcing  = draft.icing || (draft.spIcing ? { ...draft.spIcing, value: draft.spIcing.value.replace(/^sp-/, '').replace('ganache-glaze', 'chocolate-ganache-glaze') } : null);
            const mergedExtras   = [...(draft.extras || []), ...(draft.eventDecorations || [])];

            order = {
                ...createInitialOrder(),
                ...draft,
                base:           resolvedBase,
                icing:          resolvedIcing,
                extras:         mergedExtras,
                occasion:       typeof draft.occasion === 'object' && draft.occasion ? draft.occasion.name : (draft.occasion || ''),
                specialRequest: draft.specialRequest || draft.spSpecialRequest || ''
            };

            if (draft.step) {
                currentStep = Math.min(Math.max(1, Number(draft.step)), MAX_STEP);
            }

            if (occasionInput && order.occasion)       occasionInput.value   = order.occasion;
            if (eventDateInput && order.eventDate)     eventDateInput.value  = order.eventDate;
            if (guestCountInput && order.guestCount)   guestCountInput.value = order.guestCount;
            if (colorThemeInput && order.colorTheme)   colorThemeInput.value = order.colorTheme;
            if (venueTypeInput && order.venueType)     venueTypeInput.value  = order.venueType;
            if (specialRequest && order.specialRequest) specialRequest.value = order.specialRequest;

            syncSelectionsUI();
            calculateTotal();
            updateSummary();
            showNotification('Draft loaded successfully!', 'success');
        } catch (err) {
            console.error('Error loading draft:', err);
        }
    }

    function syncSelectionsUI() {
        const selectedMap = {
            base:    order.base ? [order.base.value] : [],
            filling: (order.fillings || []).map(f => f.value),
            icing:   order.icing ? [order.icing.value] : [],
            extra:   (order.extras || []).map(ex => ex.value)
        };

        document.querySelectorAll('.option-card').forEach(card => {
            const vals = selectedMap[card.dataset.option] || [];
            const isSelected = vals.includes(card.dataset.value);
            markCardSelected(card, card.querySelector('.select-btn'), isSelected);
        });

        document.querySelectorAll('.size-btn').forEach(b => {
            b.classList.toggle('active', order.size && b.dataset.size === String(order.size.inches));
        });
        document.querySelectorAll('.layer-btn').forEach(b => {
            b.classList.toggle('active', order.layers && Number(b.dataset.layers) === Number(order.layers.count));
        });
        document.querySelectorAll('.tier-btn').forEach(b => {
            b.classList.toggle('active', order.tiers && Number(b.dataset.tiers) === Number(order.tiers.count));
        });
    }

    /* ============================================================
       SUBMIT ORDER
    ============================================================ */
    function submitOrder() {
        if (!order.base) {
            showNotification('Please select a cake base', 'error');
            currentStep = 1; updateStepDisplay(); return;
        }
        if (order.fillings.length === 0) {
            showNotification('Please select at least one filling', 'error');
            currentStep = 2; updateStepDisplay(); return;
        }
        if (!order.icing) {
            showNotification('Please select an icing', 'error');
            currentStep = 3; updateStepDisplay(); return;
        }

        showCustomerDetailsModal();
    }

    function showCustomerDetailsModal() {
        const existing = document.getElementById('customer-details-modal');
        if (existing) existing.remove();

        const user = (typeof Auth !== 'undefined' && Auth.getUser()) || {};
        const prefillName  = user.name  || '';
        const prefillEmail = user.email || '';
        const prefillPhone = user.phone || '';

        const modal = document.createElement('div');
        modal.id = 'customer-details-modal';
        modal.style.cssText = `
            position:fixed; inset:0; background:rgba(0,0,0,0.7);
            display:flex; align-items:center; justify-content:center;
            z-index:10000; padding:20px;
        `;
        modal.innerHTML = `
            <div style="background:#fff; border-radius:16px; padding:32px; width:100%; max-width:440px; box-shadow:0 20px 60px rgba(0,0,0,0.3);">
                <h3 style="margin:0 0 6px; font-family:'Playfair Display',serif; font-size:1.4rem;">Almost done!</h3>
                <p style="margin:0 0 20px; color:#666; font-size:0.9rem;">Fill in your contact details so we can confirm your custom cake order.</p>
                <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:#333;">Full Name *</label>
                <input id="cd-name" type="text" placeholder="Your full name" style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box;margin-bottom:12px;">
                <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:#333;">Phone Number *</label>
                <input id="cd-phone" type="tel" placeholder="+977 98XXXXXXXX" style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box;margin-bottom:12px;">
                <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:#333;">Email Address *</label>
                <input id="cd-email" type="email" placeholder="you@example.com" style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;box-sizing:border-box;margin-bottom:20px;">
                <div style="display:flex;gap:10px;">
                    <button id="cd-submit" style="flex:1;padding:12px;background:var(--primary, #9c88ff);color:#fff;border:none;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer;">
                        Place Order
                    </button>
                    <button id="cd-cancel" style="padding:12px 16px;background:#f0f0f0;border:none;border-radius:8px;font-size:14px;cursor:pointer;">
                        Cancel
                    </button>
                </div>
                <p id="cd-error" style="color:#e74c3c;font-size:13px;margin:10px 0 0;display:none;"></p>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('cd-name').value  = prefillName;
        document.getElementById('cd-phone').value = prefillPhone;
        document.getElementById('cd-email').value = prefillEmail;

        document.getElementById('cd-cancel').addEventListener('click', () => modal.remove());
        modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
        document.getElementById('cd-submit').addEventListener('click', () => submitToBackend(modal));
    }

    async function submitToBackend(modal) {
        const name  = document.getElementById('cd-name').value.trim();
        const phone = document.getElementById('cd-phone').value.trim();
        const email = document.getElementById('cd-email').value.trim();
        const errorEl = document.getElementById('cd-error');

        if (!name || !phone || !email) {
            errorEl.textContent = 'Please fill in all required fields.';
            errorEl.style.display = 'block';
            return;
        }
        if (!/\S+@\S+\.\S+/.test(email)) {
            errorEl.textContent = 'Please enter a valid email address.';
            errorEl.style.display = 'block';
            return;
        }

        const placeOrderBtn = document.getElementById('cd-submit');
        placeOrderBtn.disabled = true;
        placeOrderBtn.textContent = 'Submitting...';
        errorEl.style.display = 'none';

        try {
            const fd = new FormData();

            fd.append('customerName', name);
            fd.append('phone', phone);
            fd.append('email', email);
            fd.append('orderMode', 'unified');

            fd.append('flavor',   order.base  ? order.base.name : 'Not specified');
            fd.append('size',     order.size  ? `${order.size.inches}"` : '8"');
            fd.append('layers',   order.layers ? String(order.layers.count) : '2');
            fd.append('tiers',    order.tiers  ? String(order.tiers.count)  : '1');
            fd.append('icing',    order.icing ? order.icing.name : 'Not specified');
            fd.append('fillings', order.fillings.map(f => f.name).join(', '));
            fd.append('extras',   order.extras.map(e => e.name).join(', '));

            fd.append('occasion',   order.occasion   || '');
            fd.append('eventDate',  order.eventDate  || '');
            fd.append('guestCount', order.guestCount || '');
            fd.append('colorTheme', order.colorTheme || '');
            fd.append('venueType',  order.venueType  || '');
            fd.append('specialRequest', order.specialRequest || '');

            const fillingsSum = order.fillings.reduce((s, f) => s + f.price, 0);
            const extrasSum   = order.extras.reduce((s, e) => s + e.price, 0);
            const baseParts   = (order.base ? order.base.price : 0) + fillingsSum + (order.icing ? order.icing.price : 0);
            const upgrades    = order.size.price + order.layers.price + order.tiers.price + extrasSum;

            fd.append('basePrice',     String(baseParts));
            fd.append('upgradesTotal', String(upgrades));
            fd.append('finalPrice',    String(Math.round(order.total)));

            if (imageUpload && imageUpload.files[0]) {
                fd.append('referenceImage', imageUpload.files[0]);
            }

            const res  = await fetch('/api/orders/custom', { method: 'POST', body: fd });
            const data = await res.json();

            if (res.ok && data.success) {
                modal.remove();
                localStorage.removeItem('cloudbake_draft');

                const orderId = String(data.data._id).slice(-6).toUpperCase();
                if (orderIdEl) orderIdEl.textContent = orderId;
                const isEventCake = Boolean(order.occasion || order.tiers.count > 1);
                if (modalTitle) {
                    modalTitle.textContent = 'Your custom cake order has been received!';
                }
                if (modalMessage) {
                    modalMessage.textContent = isEventCake
                        ? 'Our cake specialists will contact you within 24 hours to confirm every event detail and delivery schedule.'
                        : "We'll contact you shortly to confirm details and provide final confirmation.";
                }

                successModal.style.display = 'flex';
            } else {
                errorEl.textContent = data.message || 'Submission failed. Please try again.';
                errorEl.style.display = 'block';
                placeOrderBtn.disabled = false;
                placeOrderBtn.textContent = 'Place Order';
            }
        } catch (err) {
            console.error('Order submission error:', err);
            errorEl.textContent = 'Network error — could not reach server. Please try again.';
            errorEl.style.display = 'block';
            placeOrderBtn.disabled = false;
            placeOrderBtn.textContent = 'Place Order';
        }
    }

    /* ============================================================
       HELPERS
    ============================================================ */
    function closeModal() {
        successModal.style.display = 'none';
    }

    function resetForm() {
        closeModal();
        clearAllSelections(true);
        currentStep = 1;
        updateStepDisplay();
    }

    function showNotification(message, type) {
        const notification = document.createElement('div');
        notification.innerHTML = `<i class="fas fa-${getNotificationIcon(type)}"></i><span>${message}</span>`;
        notification.style.cssText = `
            position:fixed; top:20px; right:20px;
            background:${getNotificationColor(type)};
            color:white; padding:1rem 1.5rem;
            border-radius:8px; display:flex;
            align-items:center; gap:0.5rem;
            z-index:9999; animation:slideIn 0.3s ease;
            font-family:'Poppins',sans-serif; font-size:0.9rem;
            box-shadow:0 4px 15px rgba(0,0,0,0.2);
        `;
        document.body.appendChild(notification);
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);

        if (!document.getElementById('notification-keyframes')) {
            const style = document.createElement('style');
            style.id = 'notification-keyframes';
            style.textContent = `
                @keyframes slideIn  { from { transform:translateX(110%); opacity:0; } to { transform:translateX(0); opacity:1; } }
                @keyframes slideOut { from { transform:translateX(0); opacity:1; } to { transform:translateX(110%); opacity:0; } }
            `;
            document.head.appendChild(style);
        }
    }

    function getNotificationIcon(type) {
        const icons = { success: 'check-circle', error: 'exclamation-circle', warning: 'exclamation-triangle' };
        return icons[type] || 'info-circle';
    }

    function getNotificationColor(type) {
        const colors = { success: '#4cd964', error: '#ff3b30', warning: '#ff9500' };
        return colors[type] || '#007aff';
    }
});
