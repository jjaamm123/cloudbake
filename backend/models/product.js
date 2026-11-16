const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name:        { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    category: {
        type:     String,
        required: true,
        trim:     true,
        enum:     ['Cakes', 'Pastries', 'Donuts', 'Breads', 'Seasonal'],
    },
    image:       { type: String, required: true, trim: true },
    rating:      { type: Number, default: 4.5 },
    numReviews:  { type: Number, default: 0 },
    isAvailable: { type: Boolean, default: true },
    isSpecial:   { type: Boolean, default: false },

    // ── Legacy single-price fields (kept for backward compat) ─────────────
    // Existing products that don't use piece/whole options still work via
    // these fields. New products should use the option fields below instead.
    price: { type: Number, default: 0 },
    stock: { type: Number, default: 0 },

    // ── Advanced selling options ──────────────────────────────────────────
    // A product can be sold as a piece, as a whole cake, or both.
    // Leave both false to fall back to the legacy price/stock fields above.
    sellAsPiece:  { type: Boolean, default: false },
    piecePrice:   { type: Number,  default: 0 },
    pieceStock:   { type: Number,  default: 0 },

    sellAsWhole:  { type: Boolean, default: false },
    wholePrice:   { type: Number,  default: 0 },
    wholeStock:   { type: Number,  default: 0 },
});

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);