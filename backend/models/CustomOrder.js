const mongoose = require('mongoose');

const customOrderSchema = new mongoose.Schema({
    // ── Customer Details ────────────────────────────────────────
    customerName:  { type: String, required: true, trim: true },
    email:         { type: String, required: true, trim: true },
    phone:         { type: String, required: true, trim: true },

    // ── Order Mode ──────────────────────────────────────────────
    orderMode: {
        type: String,
        enum: ['regular', 'special', 'unified'],
        default: 'unified'
    },

    // ── Regular Mode Fields ─────────────────────────────────────
    flavor:          { type: String, default: 'Not specified' }, // base cake flavor
    size:            { type: String, default: '8"' },            // e.g. "8\"", "10\""
    layers:          { type: String, default: '2' },             // e.g. "2", "3", "4"
    icing:           { type: String, default: 'Not specified' },
    fillings:        { type: String, default: '' },              // comma-separated
    extras:          { type: String, default: '' },              // comma-separated

    // ── Special Mode Fields ─────────────────────────────────────
    occasion:        { type: String, default: '' },
    tiers:           { type: String, default: '1' },
    eventDate:       { type: String, default: '' },
    guestCount:      { type: String, default: '' },
    colorTheme:      { type: String, default: '' },
    venueType:       { type: String, default: '' },
    eventDecorations:{ type: String, default: '' },              // comma-separated

    // ── Shared ──────────────────────────────────────────────────
    specialRequest:  { type: String, default: '' },
    referenceImage:  { type: String, default: '' },              // filename in /uploads

    // ── Pricing ─────────────────────────────────────────────────
    basePrice:       { type: Number, default: 0 },
    upgradesTotal:   { type: Number, default: 0 },
    finalPrice:      { type: Number, default: 0 },

    // ── Status ──────────────────────────────────────────────────
    status: {
        type: String,
        default: 'Pending',
        enum: ['Pending', 'Confirmed', 'Baking', 'Completed', 'Cancelled']
    }
}, { timestamps: true });

module.exports = mongoose.model('CustomOrder', customOrderSchema);