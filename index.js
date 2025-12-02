import express from "express";
import path from "path";
import pg from "pg";
import bodyParser from "body-parser";
import multer from "multer";
import { fileURLToPath } from "url";
import fs from "fs";
import dotenv from "dotenv";
import cors from "cors";
dotenv.config();

import Stripe from "stripe";
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const app = express();
const port = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Auto-create uploads folder
const uploadPath = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath);
}

// FRONTEND URL (Netlify)
const FRONTEND = "https://692f157c116e49308d521f5c--sparkly-fudge-a00ed8.netlify.app";

// CORS
app.use(
  cors({
    origin: FRONTEND,
    methods: ["GET", "POST"],
  })
);

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json());

// PostgreSQL
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

db.connect()
  .then(() => console.log("Connected to PostgreSQL"))
  .catch(err => console.error("Database connection error:", err));

// ------------------ MULTER STORAGE FIX (IMPORTANT) ------------------
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  }
});
const upload = multer({ storage: storage });
// -------------------------------------------------------------------

// HOME
app.get("/", (req, res) => {
  res.send("Backend running successfully.");
});

// ----------------------- API ROUTES -----------------------

// REGISTER
app.post("/api/register", async (req, res) => {
  try {
    const {
      clientnamefirst,
      clientnamelast,
      JobProfile,
      contactno,
      exampleInputEmail1,
      exampleInputPassword1
    } = req.body;

    await db.query(
      "INSERT INTO register (fname, lname, jobProfile, contactnumber, email, password) VALUES ($1,$2,$3,$4,$5,$6)",
      [
        clientnamefirst,
        clientnamelast,
        JobProfile,
        contactno,
        exampleInputEmail1,
        exampleInputPassword1
      ]
    );

    return res.redirect(`${FRONTEND}/success.html`);

  } catch (err) {
    console.error(err);
    return res.redirect(`${FRONTEND}/fail.html`);
  }
});

// LOGIN
app.post("/api/login", async (req, res) => {
  try {
    const email = req.body.exampleInputEmail1;
    const password = req.body.exampleInputPassword1;

    const result = await db.query(
      "SELECT * FROM register WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.redirect(`${FRONTEND}/loginfail.html`);
    }

    const user = result.rows[0];

    if (password === user.password) {
      return res.redirect(`${FRONTEND}/loginsuccess.html`);
    } else {
      return res.redirect(`${FRONTEND}/loginfail.html`);
    }

  } catch (err) {
    console.error(err);
    return res.redirect(`${FRONTEND}/loginfail.html`);
  }
});

// NETWORK
app.get("/network", async (req, res) => {
  try {
    const result = await db.query("SELECT fname, lname, email FROM register;");
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// ACHIEVEMENT UPLOAD
app.post("/api/achievements", upload.single("resume"), async (req, res) => {
  try {
    const { type, numberofachievements } = req.body;
    const fileName = req.file ? req.file.filename : null;

    await db.query(
      "INSERT INTO achieve (type, numberofachievements, filepath) VALUES ($1, $2, $3)",
      [type, numberofachievements, fileName]
    );

    return res.redirect(`${FRONTEND}/uploadsuccess.html`);

  } catch (err) {
    console.error(err);
    return res.redirect(`${FRONTEND}/uploadfail.html`);
  }
});

// STRIPE CHECKOUT
app.post("/api/create-checkout-session", async (req, res) => {
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "inr",
            product_data: { name: "Pro Subscription" },
            unit_amount: 9900
          },
          quantity: 1
        }
      ],
      success_url: `${FRONTEND}/success.html`,
      cancel_url: `${FRONTEND}/cancel.html`
    });

    res.json({ url: session.url });

  } catch (err) {
    console.error(err);
    res.json({ error: err.message });
  }
});

// SERVER START
app.listen(port, () => {
  console.log("Server running on port " + port);
});
