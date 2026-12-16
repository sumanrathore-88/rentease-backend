const mongoose = require("mongoose");

const serviceAreaSchema = new mongoose.Schema(
  {
    city: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    state: {
      type: String,
      trim: true,
      default: "",
    },
    pincodes: {
      type: [String],
      default: [],
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ServiceArea", serviceAreaSchema);
