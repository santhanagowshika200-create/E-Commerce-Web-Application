require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["user", "admin"], default: "user" }
}, { timestamps: true });

const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: String,
  price: { type: Number, required: true, min: 0 },
  category: String,
  image: String,
  stock: { type: Number, default: 20 }
}, { timestamps: true });

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    name: String, price: Number, quantity: Number
  }],
  total: Number,
  status: { type: String, default: "Placed", enum: ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"] },
  address: String
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
const Product = mongoose.model("Product", productSchema);
const Order = mongoose.model("Order", orderSchema);

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return res.status(401).json({ message: "Please login first" });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ message: "Invalid or expired token" }); }
}
function adminOnly(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Admin access only" });
  next();
}

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6)
      return res.status(400).json({ message: "Enter name, email and password (minimum 6 characters)" });
    if (await User.findOne({ email })) return res.status(409).json({ message: "Email already registered" });
    const user = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
    res.status(201).json({ message: "Registration successful", user: { id: user._id, name, email, role: user.role } });
  } catch (e) { res.status(500).json({ message: "Registration failed" }); }
});

app.post("/api/auth/login", async (req, res) => {
  const user = await User.findOne({ email: (req.body.email || "").toLowerCase() });
  if (!user || !(await bcrypt.compare(req.body.password || "", user.password)))
    return res.status(401).json({ message: "Incorrect email or password" });
  const token = jwt.sign({ id: user._id, name: user.name, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
});

app.get("/api/products", async (req, res) => {
  const filter = req.query.search ? { name: { $regex: req.query.search, $options: "i" } } : {};
  res.json(await Product.find(filter).sort({ createdAt: -1 }));
});
app.post("/api/products", auth, adminOnly, async (req, res) => {
  try { res.status(201).json(await Product.create(req.body)); }
  catch { res.status(400).json({ message: "Invalid product details" }); }
});
app.put("/api/products/:id", auth, adminOnly, async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!product) return res.status(404).json({ message: "Product not found" });
  res.json(product);
});
app.delete("/api/products/:id", auth, adminOnly, async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ message: "Product not found" });
  res.json({ message: "Product deleted" });
});

app.post("/api/orders", auth, async (req, res) => {
  try {
    const { items, address } = req.body;
    if (!Array.isArray(items) || !items.length || !address)
      return res.status(400).json({ message: "Cart and delivery address are required" });
    let total = 0, orderItems = [];
    for (const item of items) {
      const product = await Product.findById(item.productId);
      const qty = Number(item.quantity);
      if (!product || !Number.isInteger(qty) || qty < 1 || product.stock < qty)
        return res.status(400).json({ message: "A product is unavailable or out of stock" });
      product.stock -= qty;
      await product.save();
      total += product.price * qty;
      orderItems.push({ product: product._id, name: product.name, price: product.price, quantity: qty });
    }
    const order = await Order.create({ user: req.user.id, items: orderItems, total, address });
    res.status(201).json(order);
  } catch { res.status(500).json({ message: "Could not place order" }); }
});
app.get("/api/orders/my", auth, async (req, res) => {
  res.json(await Order.find({ user: req.user.id }).sort({ createdAt: -1 }));
});
app.get("/api/orders", auth, adminOnly, async (req, res) => {
  res.json(await Order.find().populate("user", "name email").sort({ createdAt: -1 }));
});
app.patch("/api/orders/:id/status", auth, adminOnly, async (req, res) => {
  const allowed = ["Placed", "Processing", "Shipped", "Delivered", "Cancelled"];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: "Invalid status" });
  const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
  if (!order) return res.status(404).json({ message: "Order not found" });
  res.json(order);
});

async function seed() {
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  if (process.env.ADMIN_PASSWORD && !(await User.findOne({ email: adminEmail }))) {
    await User.create({ name: "Store Admin", email: adminEmail,
      password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10), role: "admin" });
  }
  if (!(await Product.countDocuments())) {
    await Product.insertMany([
      { name: "Wireless Headphones", description: "Comfortable everyday sound.", price: 1499, category: "Electronics", image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700", stock: 15 },
      { name: "Classic Watch", description: "Minimal design for every day.", price: 2199, category: "Accessories", image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700", stock: 12 },
      { name: "Everyday Backpack", description: "A practical carry companion.", price: 999, category: "Lifestyle", image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=700", stock: 18 },
      { name: "Running Sneakers", description: "Lightweight comfort for daily wear.", price: 1899, category: "Fashion", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=700", stock: 10 }
    ]);
  }
}

const port = process.env.PORT || 5000;
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => { console.log("MongoDB connected"); await seed(); app.listen(port, () => console.log(`Store running at http://localhost:${port}`)); })
  .catch(err => { console.error("MongoDB connection failed:", err.message); process.exit(1); });
