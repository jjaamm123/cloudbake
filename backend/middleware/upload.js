// middleware/upload.js
const multer = require('multer');
const path = require('path');

// Configure where and how to save the files
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/'); // Saves files to a folder named "uploads"
    },
    filename: function (req, file, cb) {
        // Renames the file to a timestamp so you don't get naming conflicts
        cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname)); 
    }
});

// Security: Only accept image files
const fileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Not an image file!'), false);
    }
};

const upload = multer({ 
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // Limits file size to 5MB
});

module.exports = upload;