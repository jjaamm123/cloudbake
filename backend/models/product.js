const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    category: { 
        type: String, 
        required: true,
        enum: ['cake', 'cupcake', 'pastry', 'cookie', 'bread', 'donuts', 'breads', 'seasonal'] 
    },
    image: { type: String, required: true },
    rating: { type: Number, default: 4.5 },
    isAvailable: { type: Boolean, default: true },
    stock: { type: Number, default: 0 },
    isSpecial: { type: Boolean, default: false }
});

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);