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
    rating:      { type: Number, default: 0 },
    numReviews:  { type: Number, default: 0 },
    isAvailable: { type: Boolean, default: true },
    isSpecial:   { type: Boolean, default: false },

    // Legacy single-price fields (used when piece/whole options are disabled)
    price: { type: Number, default: 0 },
    stock: { type: Number, default: 0 },

    // Dual-variant selling options (piece vs whole cake)
    sellAsPiece:  { type: Boolean, default: false },
    piecePrice:   { type: Number,  default: 0 },
    pieceStock:   { type: Number,  default: 0 },

    sellAsWhole:  { type: Boolean, default: false },
    wholePrice:   { type: Number,  default: 0 },
    wholeStock:   { type: Number,  default: 0 },
    wholeWeight:  { type: Number,  default: 0, min: 0 },
});

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);