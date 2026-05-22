const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./models/user');
const Product = require('./models/product');
const Order = require('./models/order');

// Load env variables
dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/cloudbake';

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
            role: 'admin',
            type: 'admin'
        });

        const customerUser = await User.create({
            name: 'Test Customer',
            email: 'customer@example.com',
            password: 'password123',
            type: 'customer'
        });

        const wholesaleUser = await User.create({
            name: 'Wholesale Bakery Co.',
            email: 'wholesale@example.com',
            password: 'wholesale123',
            type: 'wholesale',
            isApprovedWholesale: true,
            businessName: 'Wholesale Bakery Co.',
            businessType: 'Cafe',
            businessPhone: '123-456-7890'
        });

        // 3. Seed Products
        console.log('🍰 Seeding products...');
        const products = await Product.insertMany([
            {
                name: 'Classic Chocolate Cake',
                description: 'Rich, moist chocolate cake with dark chocolate ganache.',
                price: 1500,
                category: 'cake',
                image: '/uploads/chocolate_cake.jpg',
                rating: 4.8,
                stock: 12
            },
            {
                name: 'Vanilla Bean Cupcake',
                description: 'Fluffy vanilla cupcake topped with vanilla buttercream.',
                price: 150,
                category: 'cupcake',
                image: '/uploads/vanilla_cupcake.jpg',
                rating: 4.5,
                stock: 30
            },
            {
                name: 'Strawberry Croissant',
                description: 'Flaky pastry filled with fresh strawberries and cream.',
                price: 350,
                category: 'pastry',
                image: '/uploads/strawberry_croissant.jpg',
                rating: 4.9,
                stock: 3 // Low stock item
            },
            {
                name: 'Matcha Green Tea Donut',
                description: 'Glazed donut infused with premium matcha green tea.',
                price: 200,
                category: 'donuts',
                image: '/uploads/matcha_donut.jpg',
                rating: 4.2,
                stock: 15
            },
            {
                name: 'Sourdough Loaf',
                description: 'Freshly baked artisanal sourdough bread.',
                price: 450,
                category: 'breads',
                image: '/uploads/sourdough.jpg',
                rating: 4.7,
                stock: 8
            },
            {
                name: 'Red Velvet Cake',
                description: 'Classic red velvet layered with cream cheese frosting.',
                price: 1800,
                category: 'cake',
                image: '/uploads/red_velvet.jpg',
                rating: 4.6,
                stock: 4 // Low stock item
            },
            {
                name: 'Chocolate Chip Cookies (Half Dozen)',
                description: 'Chewy and soft cookies packed with chocolate chips.',
                price: 600,
                category: 'cookie',
                image: '/uploads/chocolate_cookies.jpg',
                rating: 4.9,
                stock: 25
            },
            {
                name: 'Seasonal Fruit Tart',
                description: 'Crisp pastry shell filled with custard and topped with fresh seasonal fruit.',
                price: 1200,
                category: 'seasonal',
                image: '/uploads/fruit_tart.jpg',
                rating: 4.4,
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
