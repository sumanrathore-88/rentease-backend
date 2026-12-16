const mongoose = require("mongoose");

const rentalItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    productName: { type: String, required: true },
    monthlyRent: { type: Number, required: true },
    securityDeposit: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
  },
  { _id: false }
);

const extensionRequestSchema = new mongoose.Schema(
  {
    months: { type: Number, min: 1, max: 12 },
    status: {
      type: String,
      enum: ["not_requested", "pending", "approved", "rejected"],
      default: "not_requested",
    },
    requestedAt: { type: Date },
  },
  { _id: false }
);

const rentalSchema = new mongoose.Schema(
  {
    customerName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    deliveryAddress: { type: String, required: true },
    deliveryDate: { type: Date, required: true },
    items: { type: [rentalItemSchema], required: true },
    monthlyTotal: { type: Number, required: true },
    depositTotal: { type: Number, required: true },
    status: {
      type: String,
      enum: ["pending", "active", "returned", "cancelled"],
      default: "pending",
    },
    pickupDate: { type: Date },
    pickupStatus: {
      type: String,
      enum: ["not_requested", "requested", "scheduled", "completed", "cancelled"],
      default: "not_requested",
    },
    extensionMonths: { type: Number, default: 0, min: 0 },
    extensionRequest: {
      type: extensionRequestSchema,
      default: () => ({}),
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Rental", rentalSchema);
