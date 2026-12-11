

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const dotenv = require("dotenv");
const path = require("path");
const mongoose = require("mongoose");

dotenv.config({
    path: path.resolve(__dirname, "../.env")
});

const connectDB = require("./config/db");
const authRoutes = require("./routes/auth");
const queueRoutes = require("./routes/queues");

const app = express();
const server = http.createServer(app);
const frontendPath = path.resolve(__dirname, "../frontend");

const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "16kb" }));

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
    }
});

app.set("io", io);

// Health check
app.get("/api/health", (req, res) => {
    const databaseConnected = mongoose.connection.readyState === 1;
    res.status(databaseConnected ? 200 : 503).json({
        success: databaseConnected,
        message: "QueueFlow backend is running",
        database: databaseConnected ? "Connected" : "Disconnected",
        timestamp: new Date().toISOString()
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/queues", queueRoutes);
app.use("/api", (req, res) => {
    res.status(404).json({ success: false, message: "API endpoint not found" });
});

io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("join-queue", (queueId) => {
        if (typeof queueId === "string" && queueId.trim()) {
            socket.join(queueId);
        }
    });

    socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);
    });
});

app.use(express.static(frontendPath));
app.get(/.*/, (req, res, next) => {
    if (req.path.startsWith("/api/")) {
        return next();
    }
    return res.sendFile(path.join(frontendPath, "index.html"), (error) => {
        if (error) {
            next(error);
        }
    });
});

app.use((error, req, res, next) => {
    console.error("Request failed:", error.message);
    if (res.headersSent) {
        return next(error);
    }
    return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Internal server error"
    });
});

// Start server after database connection
const startServer = async () => {
    try {
        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing from .env");
        }

        await connectDB();

        server.listen(PORT, () => {
            console.log(`QueueFlow server running at http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();
