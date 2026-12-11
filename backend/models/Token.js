const mongoose = require("mongoose");

const tokenSchema = new mongoose.Schema(
    {
        queue: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Queue",
            required: true,
            index: true
        },
        number: {
            type: Number,
            required: true
        },
        customerName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },
        phone: {
            type: String,
            trim: true,
            maxlength: 32,
            default: ""
        },
        status: {
            type: String,
            enum: ["waiting", "serving", "completed", "cancelled"],
            default: "waiting"
        },
        calledAt: Date,
        completedAt: Date
    },
    { timestamps: true }
);

tokenSchema.index({ queue: 1, number: 1 }, { unique: true });

module.exports = mongoose.model("Token", tokenSchema);
