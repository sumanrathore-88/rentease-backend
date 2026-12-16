const express = require("express");
const mongoose = require("mongoose");
const Rental = require("../models/Rental");
const Product = require("../models/Product");
const Maintenance = require("../models/Maintenance");
const requireAuth = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/requireAdmin");

const router = express.Router();
const categories = ["Furniture", "Appliances"];

function validateProductData(body, partial = false) {
  const data = {};
  const has = (field) => Object.prototype.hasOwnProperty.call(body, field);

  for (const field of ["name", "city", "description", "imageUrl"]) {
    if (partial && !has(field)) continue;
    const value = body[field];
    const required = ["name", "city", "imageUrl"].includes(field);
    if (typeof value !== "string" || (required && !value.trim())) {
      return { error: `${field} must be a valid text value.` };
    }
    data[field] = value.trim();
  }

  if (!partial || has("category")) {
    if (!categories.includes(body.category)) {
      return { error: "Category must be Furniture or Appliances." };
    }
    data.category = body.category;
  }

  for (const field of ["monthlyRent", "securityDeposit"]) {
    if (partial && !has(field)) continue;
    const value = body[field];
    const number = Number(value);
    if (value === "" || !Number.isFinite(number) || number < 0) {
      return { error: `${field} must be a non-negative number.` };
    }
    data[field] = number;
  }

  if (!partial || has("tenureOptions")) {
    if (
      !Array.isArray(body.tenureOptions) ||
      body.tenureOptions.length === 0 ||
      body.tenureOptions.some((months) => !Number.isInteger(Number(months)) || Number(months) <= 0)
    ) {
      return { error: "Choose one or more valid rental durations in months." };
    }
    data.tenureOptions = body.tenureOptions.map(Number);
  }

  if (has("available")) {
    if (typeof body.available !== "boolean") {
      return { error: "available must be true or false." };
    }
    data.available = body.available;
  } else if (!partial) {
    data.available = true;
  }

  if (partial && Object.keys(data).length === 0) {
    return { error: "Provide at least one product field to update." };
  }

  return { data };
}

router.get("/overview", requireAuth, requireAdmin, async (req, res) => {
  try {
    const [rentalGroups, productGroups, maintenanceGroups] = await Promise.all([
      Rental.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            monthlyTotal: { $sum: "$monthlyTotal" },
          },
        },
      ]),
      Product.aggregate([
        {
          $group: {
            _id: "$available",
            count: { $sum: 1 },
          },
        },
      ]),
      Maintenance.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const rentalByStatus = Object.fromEntries(
      rentalGroups.map((group) => [group._id || "unknown", group])
    );
    const productByAvailability = Object.fromEntries(
      productGroups.map((group) => [String(group._id), group.count])
    );
    const maintenanceByStatus = Object.fromEntries(
      maintenanceGroups.map((group) => [group._id || "unknown", group.count])
    );

    const rentalCount = (status) => rentalByStatus[status]?.count || 0;
    const activeGroup = rentalByStatus.active;
    const totalProducts = productGroups.reduce((sum, group) => sum + group.count, 0);

    res.json({
      rentals: {
        total: rentalGroups.reduce((sum, group) => sum + group.count, 0),
        pending: rentalCount("pending"),
        active: rentalCount("active"),
        returned: rentalCount("returned"),
        cancelled: rentalCount("cancelled"),
      },
      monthlyRecurringRevenue: activeGroup?.monthlyTotal || 0,
      products: {
        total: totalProducts,
        available: productByAvailability.true || 0,
        unavailable: totalProducts - (productByAvailability.true || 0),
      },
      maintenance: {
        total: maintenanceGroups.reduce((sum, group) => sum + group.count, 0),
        open: maintenanceByStatus.open || 0,
        inProgress: maintenanceByStatus.in_progress || 0,
        resolved: maintenanceByStatus.resolved || 0,
        cancelled: maintenanceByStatus.cancelled || 0,
      },
    });
  } catch (error) {
    console.error("Could not load admin overview:", error.message);
    res.status(500).json({ message: "Could not load analytics overview." });
  }
});

router.get("/rentals", requireAuth, requireAdmin, async (req, res) => {
  try {
    const rentals = await Rental.find()
      .sort({ createdAt: -1 })
      .populate("user", "name email")
      .populate("items.product", "name category");

    res.json({ count: rentals.length, rentals });
  } catch (error) {
    console.error("Could not load admin rentals:", error.message);
    res.status(500).json({ message: "Could not load rental requests." });
  }
});

router.patch(
  "/rentals/:id/status",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Rental ID is invalid." });
      }

      const allowedStatuses = ["pending", "active", "returned", "cancelled"];
      const { status } = req.body;
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ message: "Status is invalid." });
      }

      const rental = await Rental.findByIdAndUpdate(
        req.params.id,
        { status },
        { new: true, runValidators: true }
      )
        .populate("user", "name email")
        .populate("items.product", "name category");

      if (!rental) {
        return res.status(404).json({ message: "Rental request not found." });
      }

      res.json({ message: "Rental status updated.", rental });
    } catch (error) {
      console.error("Could not update rental:", error.message);
      res.status(500).json({ message: "Could not update rental status." });
    }
  }
);

router.patch(
  "/rentals/:id/pickup",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Rental ID is invalid." });
      }

      const { pickupDate, pickupStatus } = req.body;
      const allowedPickupStatuses = ["scheduled", "completed", "cancelled"];
      if (!allowedPickupStatuses.includes(pickupStatus)) {
        return res.status(400).json({ message: "Pickup status is invalid." });
      }

      const update = { pickupStatus };
      if (pickupStatus === "scheduled") {
        const date = new Date(pickupDate);
        if (!pickupDate || Number.isNaN(date.getTime())) {
          return res.status(400).json({ message: "Choose a valid pickup date." });
        }
        update.pickupDate = date;
      }

      const rental = await Rental.findByIdAndUpdate(
        req.params.id,
        update,
        { new: true, runValidators: true }
      )
        .populate("user", "name email")
        .populate("items.product", "name category");

      if (!rental) {
        return res.status(404).json({ message: "Rental request not found." });
      }

      res.json({ message: "Pickup schedule updated.", rental });
    } catch (error) {
      console.error("Could not update pickup schedule:", error.message);
      res.status(500).json({ message: "Could not update pickup schedule." });
    }
  }
);

router.patch(
  "/rentals/:id/extension",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Rental ID is invalid." });
      }

      const { status } = req.body;
      if (!["approved", "rejected"].includes(status)) {
        return res.status(400).json({ message: "Choose approve or reject." });
      }

      const rental = await Rental.findById(req.params.id);
      if (!rental) {
        return res.status(404).json({ message: "Rental request not found." });
      }
      if (rental.extensionRequest?.status !== "pending") {
        return res.status(409).json({ message: "No pending extension request." });
      }

      if (status === "approved") {
        rental.extensionMonths = (rental.extensionMonths || 0) + rental.extensionRequest.months;
      }
      rental.extensionRequest.status = status;
      await rental.save();

      await rental.populate("user", "name email");
      await rental.populate("items.product", "name category");
      res.json({ message: `Extension request ${status}.`, rental });
    } catch (error) {
      console.error("Could not review extension request:", error.message);
      res.status(500).json({ message: "Could not review extension request." });
    }
  }
);

router.get("/maintenance", requireAuth, requireAdmin, async (req, res) => {
  try {
    const requests = await Maintenance.find()
      .sort({ createdAt: -1 })
      .populate("user", "name email")
      .populate("rental", "deliveryDate status");

    res.json({ count: requests.length, requests });
  } catch (error) {
    console.error("Could not load maintenance requests:", error.message);
    res.status(500).json({ message: "Could not load maintenance requests." });
  }
});

router.patch(
  "/maintenance/:id/status",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Maintenance request ID is invalid." });
      }

      const allowedStatuses = ["open", "in_progress", "resolved", "cancelled"];
      const { status } = req.body;
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ message: "Maintenance status is invalid." });
      }

      const request = await Maintenance.findByIdAndUpdate(
        req.params.id,
        { status },
        { new: true, runValidators: true }
      )
        .populate("user", "name email")
        .populate("rental", "deliveryDate status");

      if (!request) {
        return res.status(404).json({ message: "Maintenance request not found." });
      }

      res.json({ message: "Maintenance status updated.", request });
    } catch (error) {
      console.error("Could not update maintenance request:", error.message);
      res.status(500).json({ message: "Could not update maintenance status." });
    }
  }
);

router.get("/products", requireAuth, requireAdmin, async (req, res) => {
  try {
    const products = await Product.find().sort({ updatedAt: -1 });
    res.json({ count: products.length, products });
  } catch (error) {
    console.error("Could not load admin products:", error.message);
    res.status(500).json({ message: "Could not load products." });
  }
});

router.post("/products", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { data, error } = validateProductData(req.body);
    if (error) return res.status(400).json({ message: error });

    const product = await Product.create(data);
    res.status(201).json({ message: "Product created.", product });
  } catch (error) {
    console.error("Could not create product:", error.message);
    res.status(500).json({ message: "Could not create product." });
  }
});

router.patch("/products/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Product ID is invalid." });
    }

    const { data, error } = validateProductData(req.body, true);
    if (error) return res.status(400).json({ message: error });

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      data,
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ message: "Product not found." });
    }

    res.json({ message: "Product updated.", product });
  } catch (error) {
    console.error("Could not update product:", error.message);
    res.status(500).json({ message: "Could not update product." });
  }
});

module.exports = router;
