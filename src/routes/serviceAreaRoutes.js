const express = require("express");
const mongoose = require("mongoose");
const ServiceArea = require("../models/ServiceArea");
const requireAuth = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/requireAdmin");

const router = express.Router();

function normalizePincodes(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  return value
    .map((pincode) => String(pincode).trim())
    .filter(Boolean);
}

router.get("/", async (req, res) => {
  try {
    const areas = await ServiceArea.find({ active: true }).sort({ city: 1 });
    res.json({ count: areas.length, areas });
  } catch (error) {
    console.error("Could not load service areas:", error.message);
    res.status(500).json({ message: "Could not load service areas." });
  }
});

router.get("/admin", requireAuth, requireAdmin, async (req, res) => {
  try {
    const areas = await ServiceArea.find().sort({ city: 1 });
    res.json({ count: areas.length, areas });
  } catch (error) {
    console.error("Could not load admin service areas:", error.message);
    res.status(500).json({ message: "Could not load service areas." });
  }
});

router.post("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const city = typeof req.body.city === "string" ? req.body.city.trim() : "";
    const state = typeof req.body.state === "string" ? req.body.state.trim() : "";
    const pincodes = normalizePincodes(req.body.pincodes);

    if (!city) {
      return res.status(400).json({ message: "City is required." });
    }
    if (!pincodes) {
      return res.status(400).json({ message: "Pincodes must be a list." });
    }

    const area = await ServiceArea.create({ city, state, pincodes, active: true });
    res.status(201).json({ message: "Service area added.", area });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "This city is already listed." });
    }
    console.error("Could not add service area:", error.message);
    res.status(500).json({ message: "Could not add service area." });
  }
});

router.patch("/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Service area ID is invalid." });
    }

    const update = {};
    if (Object.prototype.hasOwnProperty.call(req.body, "city")) {
      if (typeof req.body.city !== "string" || !req.body.city.trim()) {
        return res.status(400).json({ message: "City is required." });
      }
      update.city = req.body.city.trim();
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "state")) {
      if (typeof req.body.state !== "string") {
        return res.status(400).json({ message: "State must be text." });
      }
      update.state = req.body.state.trim();
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "pincodes")) {
      const pincodes = normalizePincodes(req.body.pincodes);
      if (!pincodes) {
        return res.status(400).json({ message: "Pincodes must be a list." });
      }
      update.pincodes = pincodes;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "active")) {
      if (typeof req.body.active !== "boolean") {
        return res.status(400).json({ message: "active must be true or false." });
      }
      update.active = req.body.active;
    }
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ message: "Provide a field to update." });
    }

    const area = await ServiceArea.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    );
    if (!area) {
      return res.status(404).json({ message: "Service area not found." });
    }

    res.json({ message: "Service area updated.", area });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "This city is already listed." });
    }
    console.error("Could not update service area:", error.message);
    res.status(500).json({ message: "Could not update service area." });
  }
});

module.exports = router;
