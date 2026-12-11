const jwt = require("jsonwebtoken");

const requireAuth = (req, res, next) => {
    const authorization = req.get("authorization");
    const token = authorization && authorization.startsWith("Bearer ")
        ? authorization.slice(7)
        : "";

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Authentication required"
        });
    }

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        if (!payload || typeof payload.sub !== "string") {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token"
            });
        }
        req.userId = payload.sub;
        return next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token"
        });
    }
};

module.exports = requireAuth;
