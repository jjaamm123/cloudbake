const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, default: 'customer' },
    points: { type: Number, default: 0 },
    tier: { type: String, default: 'Bronze', enum: ['Bronze', 'Silver', 'Gold', 'Platinum', 'bronze', 'silver', 'gold', 'platinum'] },
    createdAt: { type: Date, default: Date.now },
    type: { type: String, default: 'customer', enum: ['customer', 'wholesale', 'admin'] },
    isApprovedWholesale: { type: Boolean, default: false },

    businessName: { type: String },
    businessType: { type: String },
    businessPhone: { type: String },
    taxId: { type: String },
    monthlyVolume: { type: String },
    requirements: { type: String },
    subscription: { type: String }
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