const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    price: { type: Number, required: true },
    category: { 
        type: String, 
        required: true,
        trim: true,
        enum: ['cake', 'cupcake', 'pastry', 'cookie', 'bread', 'donuts', 'breads', 'seasonal'] 
    },
    image: { type: String, required: true, trim: true },
    rating: { type: Number, default: 4.5 },
    isAvailable: { type: Boolean, default: true },
    stock: { type: Number, default: 0 },
    isSpecial: { type: Boolean, default: false }
});

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);