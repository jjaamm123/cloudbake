const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./models/user');
const Product = require('./models/product');
const Order = require('./models/order');

// Load env variables
dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cloudbake';

const seedDatabase = async () => {
    try {
        await mongoose.connect(MONGO_URI);
        console.log('✅ Connected to MongoDB');

        // 1. Wipe collections
        console.log('🗑️ Wiping existing data...');
        await User.deleteMany();
        await Product.deleteMany();
        await Order.deleteMany();

        // 2. Seed Users
        console.log('👥 Seeding users...');
        const adminUser = await User.create({
            name: 'CloudBake Admin',
            email: 'admin@cloudbake.com',
            password: 'admin123', // Will be hashed by pre-save hook
            role: 'admin'
        });

        const customerUser = await User.create({
            name: 'Test Customer',
            email: 'customer@example.com',
            password: 'password123',
            role: 'customer'
        });

        // 3. Seed Products
        console.log('🍰 Seeding products...');
        const products = await Product.insertMany([
            {
                name: 'Classic Chocolate Cake',
                description: 'Rich, moist chocolate cake with dark chocolate ganache.',
                price: 1500,
                category: 'Cakes',
                image: 'img/chocolate-fudge.jpg',
                rating: 0,
                numReviews: 0,
                stock: 12
            },
            {
                name: 'Vanilla Cloud Sponge',
                description: 'Fluffy vanilla sponge layered with light buttercream.',
                price: 850,
                category: 'Cakes',
                image: 'img/vanilla-c.jpg',
                rating: 0,
                numReviews: 0,
                stock: 15
            },
            {
                name: 'Butter Croissant',
                description: 'Flaky pastry baked fresh daily with pure butter.',
                price: 180,
                category: 'Pastries',
                image: 'img/croissant.jpg',
                rating: 0,
                numReviews: 0,
                stock: 3
            },
            {
                name: 'Classic Glazed Donuts',
                description: 'Soft yeast-raised donuts with warm sugar glaze.',
                price: 120,
                category: 'Donuts',
                image: 'img/donuts.jpg',
                rating: 0,
                numReviews: 0,
                stock: 15
            },
            {
                name: 'Artisan Dough Loaf',
                description: 'Freshly baked artisanal loaf with crisp crust.',
                price: 450,
                category: 'Breads',
                image: 'img/dough.jpg',
                rating: 0,
                numReviews: 0,
                stock: 8
            },
            {
                name: 'Red Velvet Cake',
                description: 'Classic red velvet layered with cream cheese frosting.',
                price: 1800,
                category: 'Cakes',
                image: 'img/red-velvet.jpg',
                rating: 0,
                numReviews: 0,
                stock: 4
            },
            {
                name: 'Blueberry Muffins',
                description: 'Warm, fluffy morning muffins packed with berries.',
                price: 160,
                category: 'Pastries',
                image: 'img/muffins.jpg',
                rating: 0,
                numReviews: 0,
                stock: 25
            },
            {
                name: 'Seasonal Fresh Berry Tart',
                description: 'Crisp pastry shell filled with custard and fresh seasonal berries.',
                price: 320,
                category: 'Seasonal',
                image: 'img/berries.jpg',
                rating: 0,
                numReviews: 0,
                stock: 6
            }
        ]);

        // 4. Seed Orders
        console.log('📦 Seeding orders...');
        await Order.insertMany([
            {
                user: customerUser._id,
                orderItems: [
                    {
                        name: products[0].name,
                        qty: 1,
                        price: products[0].price,
                        product: products[0]._id
                    }
                ],
                shippingAddress: {
                    address: '123 Test St',
                    city: 'Kathmandu',
                    postalCode: '44600',
                    country: 'Nepal'
                },
                paymentMethod: 'COD',
                totalPrice: 1500,
                status: 'Processing' // UI: Received
            },
            {
                user: customerUser._id,
                orderItems: [
                    {
                        name: products[1].name,
                        qty: 2,
                        price: products[1].price,
                        product: products[1]._id
                    },
                    {
                        name: products[2].name,
                        qty: 1,
                        price: products[2].price,
                        product: products[2]._id
                    }
                ],
                shippingAddress: {
                    address: '123 Test St',
                    city: 'Kathmandu',
                    postalCode: '44600',
                    country: 'Nepal'
                },
                paymentMethod: 'COD',
                totalPrice: 650,
                status: 'Confirmed' // UI: Baking
            },
            {
                user: customerUser._id,
                orderItems: [
                    {
                        name: products[6].name,
                        qty: 1,
                        price: products[6].price,
                        product: products[6]._id
                    }
                ],
                shippingAddress: {
                    address: '123 Test St',
                    city: 'Kathmandu',
                    postalCode: '44600',
                    country: 'Nepal'
                },
                paymentMethod: 'COD',
                totalPrice: 600,
                status: 'Delivered',
                isDelivered: true,
                deliveredAt: new Date()
            }
        ]);

        console.log('🎉 Seeding Complete!');
        process.exit();
    } catch (error) {
        console.error('❌ Seeding Error:', error);
        process.exit(1);
    }
};

seedDatabase();
