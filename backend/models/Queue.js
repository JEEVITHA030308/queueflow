const mongoose = require("mongoose");

const queueSchema = new mongoose.Schema(
    {
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },
        description: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },
        location: {
            type: String,
            trim: true,
            maxlength: 120,
            default: ""
        },
        status: {
            type: String,
            enum: ["open", "paused", "closed"],
            default: "open"
        },
        nextNumber: {
            type: Number,
            min: 1,
            default: 1
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Queue", queueSchema);
