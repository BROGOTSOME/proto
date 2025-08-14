// models/User.js
const mongoose = require('mongoose');


const UserSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },

    // Array of references to Picture documents
    pic_own: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Picture' // This MUST match the model name from Picture.js
        }
    ]
});

module.exports = mongoose.model('user', UserSchema);
