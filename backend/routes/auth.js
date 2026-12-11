const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

const createToken = (userId) => jwt.sign(
    { sub: userId },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
);

const toPublicUser = (user) => {
    const publicUser = {
        id: user._id.toString(),
        name: user.name,
        email: user.email
    };
    if (user.phone) {
        publicUser.phone = user.phone;
    }
    return publicUser;
};

router.post("/register", async (req, res) => {
    const { name, email, password, phone } = req.body || {};

    if (
        typeof name !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        (phone !== undefined && typeof phone !== "string") ||
        !name.trim() ||
        name.trim().length > 80 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        password.length < 8 ||
        password.length > 128 ||
        (phone && !/^[+0-9().\-\s]{7,32}$/.test(phone.trim()))
    ) {
        return res.status(400).json({
            success: false,
            message: "Provide a name, valid email, and password between 8 and 128 characters; phone is optional"
        });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
        return res.status(409).json({
            success: false,
            message: "An account with this email already exists"
        });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    try {
        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            phone: phone && phone.trim(),
            password: hashedPassword
        });

        return res.status(201).json({
            success: true,
            message: "Registration successful",
            token: createToken(user._id.toString()),
            user: toPublicUser(user)
        });
    } catch (error) {
        if (error && error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }
        throw error;
    }
});

router.post("/login", async (req, res) => {
    const { email, password } = req.body || {};

    if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({
            success: false,
            message: "Provide an email and password"
        });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() })
        .select("+password");
    const passwordMatches = user && await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
        return res.status(401).json({
            success: false,
            message: "Invalid email or password"
        });
    }

    return res.json({
        success: true,
        token: createToken(user._id.toString()),
        user: toPublicUser(user)
    });
});

module.exports = router;
