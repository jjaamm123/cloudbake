const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    phone: { type: String, default: '', trim: true, maxlength: 20 },
    address: { type: String, default: '', trim: true, maxlength: 200 },
    city: { type: String, default: 'Kathmandu', trim: true, maxlength: 50 },
    postalCode: { type: String, default: '44600', trim: true, maxlength: 20 },
    password: { type: String, required: true },
    role: { type: String, default: 'customer', trim: true },
    points: { type: Number, default: 0 },
    tier: { type: String, default: 'Bronze', trim: true, enum: ['Bronze', 'Silver', 'Gold', 'Platinum', 'bronze', 'silver', 'gold', 'platinum'] },
    createdAt: { type: Date, default: Date.now },
    type: { type: String, default: 'customer', trim: true, enum: ['customer', 'wholesale', 'admin'] },
    isApprovedWholesale: { type: Boolean, default: false },

    businessName: { type: String, trim: true, maxlength: 100 },
    businessType: { type: String, trim: true, maxlength: 100 },
    businessPhone: { type: String, trim: true, maxlength: 20 },
    taxId: { type: String, trim: true, maxlength: 50 },
    monthlyVolume: { type: String, trim: true, maxlength: 50 },
    requirements: { type: String, trim: true, maxlength: 1000 },
    subscription: { type: String, trim: true, maxlength: 100 }
});

userSchema.pre('save', async function() {

    if (!this.isModified('password')) return;

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    

});

userSchema.methods.matchPassword = async function(enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
