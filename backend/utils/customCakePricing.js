function normalizeOptionKey(val) {
    return String(val ?? '')
        .replace(/&amp;/gi, '&')
        .replace(/["']/g, '')
        .trim()
        .toLowerCase();
}

const BASE_PRICES = {
    'vanilla-sponge': 500,
    'vanilla cloud sponge': 500,
    'chocolate-fudge': 700,
    'chocolate fudge': 700,
    'red-velvet': 1200,
    'red velvet': 1200,
    'carrot-cake': 1500,
    'carrot cake': 1500,
    'champagne-rose': 1800,
    'champagne & rose sponge': 1800,
    'almond-pistachio': 1600,
    'almond & pistachio': 1600
};

const FILLING_PRICES = {
    'raspberry-jam': 499,
    'raspberry jam': 499,
    'chocolate-ganache': 699,
    'chocolate ganache': 699,
    'lemon-curd': 599,
    'lemon curd': 599,
    'cream-cheese': 599,
    'cream cheese': 599
};

const ICING_PRICES = {
    'buttercream': 799,
    'cloud buttercream': 799,
    'cream-cheese-frosting': 899,
    'cream cheese frosting': 899,
    'chocolate-ganache-glaze': 999,
    'chocolate ganache glaze': 999,
    'fondant': 1299,
    'smooth fondant': 1299,
    'royal-icing': 1499,
    'royal icing': 1499,
    'metallic-fondant': 1799,
    'metallic sheen fondant': 1799
};

const EXTRA_PRICES = {
    'fresh-berries': 699,
    'fresh berries': 699,
    'edible-flowers': 899,
    'edible flowers': 899,
    'gold-leaf': 1499,
    '24k gold leaf': 1499,
    'custom-message': 499,
    'custom message': 499,
    'sugar-flowers': 1500,
    'sugar flowers': 1500,
    'fondant-figurines': 2000,
    'fondant figurines': 2000,
    'monogram-design': 1200,
    'monogram & initials': 1200,
    'personalized-topper': 800,
    'personalized cake topper': 800,
    'pearl-lace': 1800,
    'pearl & lace detail': 1800,
    'edible-print': 999,
    'themed edible print': 999
};

const SIZE_PRICES = {
    '6': 0,
    '8': 500,
    '10': 1000,
    '12': 1500
};

const LAYER_PRICES = {
    '2': 0,
    '3': 800,
    '4': 1500
};

const TIER_PRICES = {
    '1': 0,
    '2': 3000,
    '3': 6000,
    '4': 10000
};

function parseCsvList(raw) {
    if (Array.isArray(raw)) return raw.map(v => String(v || '').trim()).filter(Boolean);
    return String(raw || '')
        .split(',')
        .map(v => v.trim())
        .filter(Boolean);
}

function lookupPrice(map, key, label) {
    const normalized = normalizeOptionKey(key);
    if (!normalized) {
        const err = new Error(`${label} selection is required.`);
        err.statusCode = 400;
        throw err;
    }
    if (!Object.prototype.hasOwnProperty.call(map, normalized)) {
        const err = new Error(`Unknown ${label.toLowerCase()} option: ${key}`);
        err.statusCode = 400;
        throw err;
    }
    return map[normalized];
}

function computeCustomCakePricing({ flavor, size, layers, tiers, icing, fillings, extras }) {
    const basePartPrice = lookupPrice(BASE_PRICES, flavor, 'Cake base');
    const icingPartPrice = lookupPrice(ICING_PRICES, icing, 'Icing');

    const fillingList = parseCsvList(fillings);
    if (fillingList.length < 1 || fillingList.length > 2) {
        const err = new Error('Please choose 1 to 2 cake fillings.');
        err.statusCode = 400;
        throw err;
    }
    const fillingsPrice = fillingList.reduce((sum, f) => sum + lookupPrice(FILLING_PRICES, f, 'Filling'), 0);

    const extrasList = parseCsvList(extras);
    const extrasPrice = extrasList.reduce((sum, ex) => sum + lookupPrice(EXTRA_PRICES, ex, 'Extra'), 0);

    const sizePrice = lookupPrice(SIZE_PRICES, size || '8', 'Size');
    const layersPrice = lookupPrice(LAYER_PRICES, layers || '2', 'Layers');
    const tiersPrice = lookupPrice(TIER_PRICES, tiers || '1', 'Tiers');

    const basePrice = basePartPrice + fillingsPrice + icingPartPrice;
    const upgradesTotal = sizePrice + layersPrice + tiersPrice + extrasPrice;
    const subtotal = basePrice + upgradesTotal;
    const tax = subtotal * 0.08;
    const finalPrice = Math.round(subtotal + tax);

    return { basePrice, upgradesTotal, subtotal, tax, finalPrice };
}

module.exports = { computeCustomCakePricing };
