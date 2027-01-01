const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const Product = require('./models/product');

const sampleProducts = [
    {
        name: "Vanilla Cloud Sponge",
        description: "Light and airy vanilla sponge layered with whipped mascarpone cream and fresh vanilla bean syrup.",
        category: "Cakes",
        image: "img/vanilla-c.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: true,
        price: 850,
        stock: 20,
        sellAsPiece: true,
        piecePrice: 150,
        pieceStock: 30,
        sellAsWhole: true,
        wholePrice: 850,
        wholeStock: 10,
        wholeWeight: 900
    },
    {
        name: "Chocolate Fudge Cake",
        description: "Decadent Dutch cocoa cake with rich dark chocolate fudge frosting and fine chocolate shavings.",
        category: "Cakes",
        image: "img/chocolate-fudge.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: true,
        price: 950,
        stock: 15,
        sellAsPiece: true,
        piecePrice: 160,
        pieceStock: 25,
        sellAsWhole: true,
        wholePrice: 950,
        wholeStock: 8,
        wholeWeight: 1000
    },
    {
        name: "Classic Red Velvet",
        description: "Velvety crimson layers topped with authentic cream cheese frosting and fine red velvet crumbs.",
        category: "Cakes",
        image: "img/red-velvet.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 990,
        stock: 12,
        sellAsPiece: true,
        piecePrice: 170,
        pieceStock: 20,
        sellAsWhole: true,
        wholePrice: 990,
        wholeStock: 6,
        wholeWeight: 1000
    },
    {
        name: "Carrot Walnut Cake",
        description: "Spiced moist carrot cake filled with roasted walnuts and silky cream cheese icing.",
        category: "Cakes",
        image: "img/carrot-cake.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 920,
        stock: 10,
        sellAsPiece: true,
        piecePrice: 155,
        pieceStock: 18,
        sellAsWhole: true,
        wholePrice: 920,
        wholeStock: 5,
        wholeWeight: 950
    },
    {
        name: "Butter Croissant",
        description: "Traditional French golden-brown layered puff pastry baked fresh daily with pure butter.",
        category: "Pastries",
        image: "img/croissant.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 180,
        stock: 40
    },
    {
        name: "Blueberry Crumb Muffin",
        description: "Freshly baked morning muffin packed with juicy wild blueberries and a cinnamon streusel top.",
        category: "Pastries",
        image: "img/muffins.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 140,
        stock: 35
    },
    {
        name: "Cream Cheese Danish",
        description: "Flaky puff pastry centered with sweetened vanilla cream cheese and a delicate lemon glaze.",
        category: "Pastries",
        image: "img/cheese.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 210,
        stock: 25
    },
    {
        name: "Artisan Macaron Box",
        description: "Assorted French almond macarons with raspberry, pistachio, chocolate ganache, and salted caramel.",
        category: "Pastries",
        image: "img/macarons.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: true,
        price: 550,
        stock: 15
    },
    {
        name: "Classic Glazed Donuts",
        description: "Melt-in-your-mouth yeast raised donuts coated with our signature warm sugar glaze.",
        category: "Donuts",
        image: "img/donuts.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 120,
        stock: 50
    },
    {
        name: "Chocolate Ganache Brownie",
        description: "Fudgy Belgian chocolate brownie bar drenched in warm dark ganache.",
        category: "Seasonal",
        image: "img/ganache.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 220,
        stock: 25
    },
    {
        name: "Fresh Berry Tart",
        description: "Crisp butter shortcrust filled with vanilla bean pastry cream and topped with fresh raspberries and berries.",
        category: "Seasonal",
        image: "img/berries.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: true,
        price: 320,
        stock: 20
    },
    {
        name: "Lemon Curd Swiss Roll",
        description: "Delicate sponge cake rolled with tangy Meyer lemon curd and lightly dusted with powdered sugar.",
        category: "Seasonal",
        image: "img/lemon.jpg",
        rating: 0,
        numReviews: 0,
        isAvailable: true,
        isSpecial: false,
        price: 260,
        stock: 15
    }
];

async function seed() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');
        await Product.deleteMany({});
        console.log('Cleared existing products');
        await Product.insertMany(sampleProducts);
        console.log('Inserted ' + sampleProducts.length + ' fresh bakery products');
        process.exit(0);
    } catch (e) {
        console.error('Seeding error:', e);
        process.exit(1);
    }
}

seed();

