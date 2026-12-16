const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Rental = require("../models/Rental");
const requireAuth = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      customerName,
      email,
      phone,
      deliveryAddress,
      deliveryDate,
      items,
    } = req.body;

    if (
      !customerName?.trim() ||
      !email?.trim() ||
      !phone?.trim() ||
      !deliveryAddress?.trim() ||
      !deliveryDate ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({
        message: "Customer, delivery, and cart details are required.",
      });
    }

    const date = new Date(deliveryDate);
    if (Number.isNaN(date.getTime())) {
      return res.status(400).json({ message: "Delivery date is invalid." });
    }

    const productIds = items.map((item) => String(item.productId || ""));
    if (productIds.some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: "A product ID is invalid." });
    }

    const uniqueIds = [...new Set(productIds)];
    const products = await Product.find({
      _id: { $in: uniqueIds },
      available: true,
    });
    const productById = new Map(
      products.map((product) => [product._id.toString(), product])
    );

    if (productById.size !== uniqueIds.length) {
      return res.status(409).json({
        message: "A product is unavailable. Refresh the catalog and try again.",
      });
    }

    const rentalItems = [];
    for (const item of items) {
      const product = productById.get(String(item.productId));
      const tenureMonths = Number(item.tenureMonths);
      const tenureIsAvailable = product.tenureOptions?.some(
        (option) => Number(option) === tenureMonths
      );

      if (!tenureIsAvailable) {
        return res.status(400).json({
          message: `Selected rental duration is invalid for ${product.name}.`,
        });
      }

      rentalItems.push({
        product: product._id,
        productName: product.name,
        monthlyRent: product.monthlyRent,
        securityDeposit: product.securityDeposit,
        tenureMonths,
      });
    }

    const rental = await Rental.create({
      customerName: customerName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryDate: date,
      items: rentalItems,
      monthlyTotal: rentalItems.reduce((sum, item) => sum + item.monthlyRent, 0),
      depositTotal: rentalItems.reduce(
        (sum, item) => sum + item.securityDeposit,
        0
      ),
      user: req.user._id,
    });

    res.status(201).json({
      message: "Rental request received.",
      rental,
    });
  } catch (error) {
    console.error("Rental request failed:", error.message);
    res.status(500).json({ message: "Could not create the rental request." });
  }
});

router.post("/:id/pickup", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Rental ID is invalid." });
    }

    const { pickupDate } = req.body;
    const date = new Date(pickupDate);
    if (!pickupDate || Number.isNaN(date.getTime())) {
      return res.status(400).json({ message: "Choose a valid pickup date." });
    }

    const rental = await Rental.findOne({
      _id: req.params.id,
      user: req.user._id,
      status: "active",
    });

    if (!rental) {
      return res.status(404).json({
        message: "Active rental not found for this account.",
      });
    }

    if (rental.pickupStatus === "completed" || rental.pickupStatus === "cancelled") {
      return res.status(409).json({
        message: "This rental already has a completed or cancelled pickup.",
      });
    }

    rental.pickupDate = date;
    rental.pickupStatus = "requested";
    await rental.save();

    res.json({ message: "Pickup request submitted.", rental });
  } catch (error) {
    console.error("Pickup request failed:", error.message);
    res.status(500).json({ message: "Could not submit pickup request." });
  }
});

router.post("/:id/extension", requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Rental ID is invalid." });
    }

    const months = Number(req.body.months);
    if (!Number.isInteger(months) || months < 1 || months > 12) {
      return res.status(400).json({
        message: "Extension must be from 1 to 12 whole months.",
      });
    }

    const rental = await Rental.findOne({
      _id: req.params.id,
      user: req.user._id,
      status: "active",
    });

    if (!rental) {
      return res.status(404).json({
        message: "Active rental not found for this account.",
      });
    }

    if (rental.extensionRequest?.status === "pending") {
      return res.status(409).json({
        message: "An extension request is already waiting for review.",
      });
    }

    rental.extensionRequest = {
      months,
      status: "pending",
      requestedAt: new Date(),
    };
    await rental.save();

    res.status(201).json({
      message: "Extension request submitted for admin review.",
      rental,
    });
  } catch (error) {
    console.error("Extension request failed:", error.message);
    res.status(500).json({ message: "Could not submit extension request." });
  }
});

router.get("/mine", requireAuth, async (req, res) => {
  try {
    const rentals = await Rental.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate("items.product", "name imageUrl category");

    res.json({ count: rentals.length, rentals });
  } catch (error) {
    console.error("Could not load rental history:", error.message);
    res.status(500).json({ message: "Could not load rental history." });
  }
});

module.exports = router;
