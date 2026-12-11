const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            unique: true
        },
        phone: {
            type: String,
            trim: true,
            maxlength: 32
        },
        password: {
            type: String,
            required: true,
            minlength: 8,
            select: false
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
