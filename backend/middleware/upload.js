const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
require('dotenv').config();

// 1. Give Cloudinary your credentials
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// 2. Tell Multer to send files straight to the Cloudinary 'cloudbake_assets' folder
const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'cloudbake_assets',
        allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp']
    }
});

// 3. Export the upload middleware with a 5MB size limit
const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 } 
});

module.exports = upload;