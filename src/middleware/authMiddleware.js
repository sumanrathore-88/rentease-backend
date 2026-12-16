const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function requireAuth(req, res, next) {
  const authHeader = req.get("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Please log in first." });
  }

  const token = authHeader.slice("Bearer ".length);

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("_id role");

    if (!user) {
      return res.status(401).json({ message: "Account not found. Log in again." });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Login expired. Please log in again." });
  }
}

module.exports = requireAuth;