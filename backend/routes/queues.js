const express = require("express");
const mongoose = require("mongoose");
const Queue = require("../models/Queue");
const Token = require("../models/Token");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const getOwnedQueue = async (queueId, userId) => {
    if (!isValidId(queueId)) {
        return null;
    }
    return Queue.findOne({ _id: queueId, owner: userId });
};

const emitQueueUpdate = (req, queueId) => {
    const io = req.app.get("io");
    if (io) {
        io.to(queueId.toString()).emit("queue:update");
    }
};

const emitQueueCatalogUpdate = (req) => {
    const io = req.app.get("io");
    if (io) {
        io.emit("queues:update");
    }
};

const getQueueSummary = async (queue) => {
    const [waitingCount, servingToken] = await Promise.all([
        Token.countDocuments({ queue: queue._id, status: "waiting" }),
        Token.findOne({ queue: queue._id, status: "serving" })
            .select("number customerName")
    ]);

    return {
        id: queue._id.toString(),
        name: queue.name,
        description: queue.description,
        location: queue.location,
        status: queue.status,
        waitingCount,
        servingNumber: servingToken ? servingToken.number : null,
        createdAt: queue.createdAt
    };
};

router.get("/", async (req, res) => {
    const queues = await Queue.find({ status: { $ne: "closed" } })
        .sort({ createdAt: -1 })
        .limit(50);
    const summaries = await Promise.all(queues.map(getQueueSummary));
    return res.json({ success: true, queues: summaries });
});

router.get("/mine", requireAuth, async (req, res) => {
    const queues = await Queue.find({ owner: req.userId }).sort({ createdAt: -1 });
    const summaries = await Promise.all(queues.map(getQueueSummary));
    return res.json({ success: true, queues: summaries });
});

router.post("/", requireAuth, async (req, res) => {
    const { name, description = "", location = "" } = req.body || {};

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 80 ||
        typeof description !== "string" ||
        description.length > 500 ||
        typeof location !== "string" ||
        location.length > 120
    ) {
        return res.status(400).json({
            success: false,
            message: "Provide a queue name; description and location must be within their length limits"
        });
    }

    const queue = await Queue.create({
        owner: req.userId,
        name: name.trim(),
        description: description.trim(),
        location: location.trim()
    });
    emitQueueCatalogUpdate(req);

    return res.status(201).json({
        success: true,
        queue: await getQueueSummary(queue)
    });
});

router.get("/:queueId", async (req, res) => {
    if (!isValidId(req.params.queueId)) {
        return res.status(400).json({ success: false, message: "Invalid queue ID" });
    }

    const queue = await Queue.findById(req.params.queueId);
    if (!queue) {
        return res.status(404).json({ success: false, message: "Queue not found" });
    }

    return res.json({ success: true, queue: await getQueueSummary(queue) });
});

router.post("/:queueId/join", async (req, res) => {
    const { name, phone = "" } = req.body || {};

    if (
        !isValidId(req.params.queueId) ||
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 80 ||
        typeof phone !== "string" ||
        phone.length > 32
    ) {
        return res.status(400).json({
            success: false,
            message: "Provide a valid queue ID, name, and optional phone number"
        });
    }

    const queue = await Queue.findOneAndUpdate(
        { _id: req.params.queueId, status: "open" },
        { $inc: { nextNumber: 1 } },
        { new: true }
    );
    if (!queue) {
        return res.status(404).json({
            success: false,
            message: "This queue is not currently accepting visitors"
        });
    }

    const token = await Token.create({
        queue: queue._id,
        number: queue.nextNumber,
        customerName: name.trim(),
        phone: phone.trim()
    });

    emitQueueUpdate(req, queue._id);
    return res.status(201).json({
        success: true,
        message: "You joined the queue",
        token: {
            id: token._id.toString(),
            number: token.number,
            status: token.status,
            createdAt: token.createdAt
        },
        queue: {
            id: queue._id.toString(),
            name: queue.name
        }
    });
});

router.get("/:queueId/tokens", requireAuth, async (req, res) => {
    const queue = await getOwnedQueue(req.params.queueId, req.userId);
    if (!queue) {
        return res.status(404).json({ success: false, message: "Queue not found" });
    }

    const tokens = await Token.find({
        queue: queue._id,
        status: { $in: ["waiting", "serving"] }
    }).sort({ number: 1 });

    return res.json({
        success: true,
        tokens: tokens.map((token) => ({
            id: token._id.toString(),
            number: token.number,
            customerName: token.customerName,
            status: token.status
        }))
    });
});

router.post("/:queueId/next", requireAuth, async (req, res) => {
    const queue = await getOwnedQueue(req.params.queueId, req.userId);
    if (!queue) {
        return res.status(404).json({ success: false, message: "Queue not found" });
    }

    const activeToken = await Token.exists({ queue: queue._id, status: "serving" });
    if (activeToken) {
        return res.status(409).json({
            success: false,
            message: "Complete the current visitor before calling the next one"
        });
    }

    const token = await Token.findOneAndUpdate(
        { queue: queue._id, status: "waiting" },
        { $set: { status: "serving", calledAt: new Date() } },
        { new: true, sort: { number: 1 } }
    );
    if (!token) {
        return res.status(404).json({ success: false, message: "No visitors are waiting" });
    }

    emitQueueUpdate(req, queue._id);
    return res.json({
        success: true,
        token: {
            id: token._id.toString(),
            number: token.number,
            customerName: token.customerName,
            status: token.status
        }
    });
});

router.post("/:queueId/complete", requireAuth, async (req, res) => {
    const queue = await getOwnedQueue(req.params.queueId, req.userId);
    if (!queue) {
        return res.status(404).json({ success: false, message: "Queue not found" });
    }

    const token = await Token.findOneAndUpdate(
        { queue: queue._id, status: "serving" },
        { $set: { status: "completed", completedAt: new Date() } },
        { new: true }
    );
    if (!token) {
        return res.status(404).json({ success: false, message: "There is no visitor being served" });
    }

    emitQueueUpdate(req, queue._id);
    return res.json({ success: true, message: "Visitor marked as complete" });
});

router.patch("/:queueId/status", requireAuth, async (req, res) => {
    const { status } = req.body || {};
    if (!["open", "paused", "closed"].includes(status)) {
        return res.status(400).json({ success: false, message: "Invalid queue status" });
    }

    const queue = await getOwnedQueue(req.params.queueId, req.userId);
    if (!queue) {
        return res.status(404).json({ success: false, message: "Queue not found" });
    }

    queue.status = status;
    await queue.save();
    emitQueueUpdate(req, queue._id);
    emitQueueCatalogUpdate(req);

    return res.json({ success: true, queue: await getQueueSummary(queue) });
});

module.exports = router;
