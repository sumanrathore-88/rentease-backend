const express = require("express");
const mongoose = require("mongoose");
const Maintenance = require("../models/Maintenance");
const Rental = require("../models/Rental");
const requireAuth = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  try {
    const { rentalId, issue } = req.body;

    if (!mongoose.isValidObjectId(rentalId)) {
      return res.status(400).json({ message: "Rental ID is invalid." });
    }

    if (typeof issue !== "string" || !issue.trim()) {
      return res.status(400).json({ message: "Describe the issue." });
    }

    if (issue.trim().length > 1000) {
      return res.status(400).json({ message: "Issue must be under 1000 characters." });
    }

    const rental = await Rental.findOne({
      _id: rentalId,
      user: req.user._id,
      status: "active",
    });

    if (!rental) {
      return res.status(404).json({
        message: "Active rental not found for this account.",
      });
    }

    const request = await Maintenance.create({
      rental: rental._id,
      user: req.user._id,
      issue: issue.trim(),
    });

    res.status(201).json({
      message: "Maintenance request submitted.",
      request,
    });
  } catch (error) {
    console.error("Maintenance request failed:", error.message);
    res.status(500).json({ message: "Could not submit maintenance request." });
  }
});

router.get("/mine", requireAuth, async (req, res) => {
  try {
    const requests = await Maintenance.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate("rental", "status deliveryDate");

    res.json({ count: requests.length, requests });
  } catch (error) {
    console.error("Could not load maintenance requests:", error.message);
    res.status(500).json({ message: "Could not load maintenance requests." });
  }
});

module.exports = router;