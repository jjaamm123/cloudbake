const mongoose = require('mongoose');

const customOrderSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    customerName:  { type: String, required: true, trim: true },
    email:         { type: String, required: true, trim: true },
    phone:         { type: String, required: true, trim: true },

    orderMode: {
        type: String,
        enum: ['regular', 'special', 'unified'],
        default: 'unified'
    },

    flavor:          { type: String, default: 'Not specified' },
    size:            { type: String, default: '8"' },
    layers:          { type: String, default: '2' },
    icing:           { type: String, default: 'Not specified' },
    fillings:        { type: String, default: '' },
    extras:          { type: String, default: '' },

    occasion:        { type: String, default: '' },
    tiers:           { type: String, default: '1' },
    eventDate:       { type: String, default: '' },
    guestCount:      { type: String, default: '' },
    colorTheme:      { type: String, default: '' },
    venueType:       { type: String, default: '' },
    eventDecorations:{ type: String, default: '' },

    specialRequest:  { type: String, default: '' },
    referenceImage:  { type: String, default: '' },

    basePrice:       { type: Number, default: 0 },
    upgradesTotal:   { type: Number, default: 0 },
    finalPrice:      { type: Number, default: 0 },

    status: {
        type: String,
        default: 'Pending',
        enum: ['Pending', 'Confirmed', 'Baking', 'Completed', 'Cancelled']
    }
}, { timestamps: true });

module.exports = mongoose.model('CustomOrder', customOrderSchema);