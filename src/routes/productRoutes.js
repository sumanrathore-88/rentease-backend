const express = require("express");
const Product = require("../models/Product");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const products = await Product.find({ available: true });
    res.json({ count: products.length, products });
  } catch (error) {
    console.error("Could not load products:", error.message);
    res.status(500).json({ message: "Could not load products." });
  }
});

module.exports = router;
