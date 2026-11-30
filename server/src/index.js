require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { connectDB } = require("./config/db");
const morningFlowRoutes = require("./routes/morningFlow");
const workoutPlanRoutes = require("./routes/workoutPlan");
const todoRoutes = require("./routes/todos");

const PORT = Number(process.env.PORT) || 4000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/my-personal-app";
const USER_ID = process.env.USER_ID || "personal";

const app = express();

app.use(cors());
app.use(express.json());

app.use(async (req, res, next) => {
  try {
    await connectDB(MONGODB_URI);
    next();
  } catch (err) {
    console.error("MongoDB connection failed:", err);
    res.status(500).json({ error: "Database connection failed" });
  }
});

app.use((req, _res, next) => {
  req.userId = req.header("x-user-id") || USER_ID;
  next();
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "my-personal-app-api" });
});

app.use("/api/morning-flow", morningFlowRoutes);
app.use("/api/workout-plan", workoutPlanRoutes);
app.use("/api/todos", todoRoutes);

// Local: listen. Vercel: export the app (no listen).
if (!process.env.VERCEL) {
  connectDB(MONGODB_URI)
    .then(() => {
      app.listen(PORT, "0.0.0.0", () => {
        console.log(`API listening on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error("Failed to start server:", err);
      process.exit(1);
    });
}

module.exports = app;
