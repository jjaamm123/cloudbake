const mongoose = require('mongoose');

const customOrderSchema = new mongoose.Schema({
    customerName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    cakeDescription: { type: String, required: true },
    flavorPreference: { type: String, default: 'Not specified' },
    referenceImage: { type: String, default: '' }, 
    status: { 
        type: String, 
        default: 'Pending Review',
        enum: ['Pending Review', 'Contacted', 'Baking', 'Completed', 'Rejected']
    }
}, { timestamps: true });

module.exports = mongoose.model('CustomOrder', customOrderSchema);