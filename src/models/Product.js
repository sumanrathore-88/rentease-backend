const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    name: String,
    city: String,
    category: String,
    description: String,
    imageUrl: String,
    monthlyRent: Number,
    securityDeposit: Number,
    tenureOptions: [mongoose.Schema.Types.Mixed],
    available: Boolean,
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Product", productSchema);