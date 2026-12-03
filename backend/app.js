import express from "express";
import dotenv from "dotenv";
import { dbConnection } from "./config/db.js";
import authRouter from "./routes/auth.route.js";
import doctorRouter from "./routes/doctor.route.js";
import { errorHandler } from "./middlewares/error.js";
import userRouter from "./routes/user.route.js";
import adminRouter from "./routes/admin.route.js";
import appointmentRouter from "./routes/appointment.route.js";
import patientRouter from "./routes/patient.route.js";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import compression from "compression";
import { globalRateLimiter, authRateLimiter } from "./middlewares/security.js";
import aiRouter from "./routes/ai.route.js";
import mongoose from "mongoose";
import { requestLogger } from "./middlewares/requestLogger.js";
import { sanitizeInput } from "./middlewares/validation.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Resolve the backend env file from this source file, not the shell's current
// directory. This also works when starting the server from the project root.
const backendDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(backendDir, ".env"), override: true });
console.log(`Gemini API key ${process.env.GEMINI_API_KEY?.trim() ? "loaded" : "not configured"}`);

const app = express();
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
app.use(requestLogger);

// Answer browser preflight requests before database checks or rate limiting.
// Otherwise a slow/unavailable database can make the browser report a CORS
// network error without receiving the required CORS headers.
const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const isDevelopmentOrigin = process.env.NODE_ENV !== "production" &&
        (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:"));
      const isAllowed = allowedOrigins.includes(origin) || isDevelopmentOrigin;

      if (isAllowed) {
        callback(null, true);
      } else {
        const error = new Error("Origin is not allowed by CORS");
        error.statusCode = 403;
        callback(error);
      }
    },
    credentials: true,
  })
);

app.use(async (req, res, next) => {
  if (req.path === "/health/live") return next();

  try {
    await dbConnection();
    next();
  } catch (error) {
    next(error);
  }
});


app.use(helmet());


app.use(compression());


app.use(cookieParser());


app.use(globalRateLimiter);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(sanitizeInput);

app.get("/", (_, res) => {
  res.send("Hello, World!");
});

const liveHandler = (_req, res) => res.status(200).json({ success: true, status: "alive" });
const readyHandler = (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  return res.status(ready ? 200 : 503).json({ success: ready, status: ready ? "ready" : "not_ready" });
};
app.get("/health/live", liveHandler);
app.get("/health/ready", readyHandler);

const mountApi = (prefix = "") => {
  app.use(`${prefix}/auth`, authRateLimiter, authRouter);
  app.use(`${prefix}/user`, userRouter);
  app.use(`${prefix}/patient`, patientRouter);
  app.use(`${prefix}/doctor`, doctorRouter);
  app.use(`${prefix}/admin`, adminRouter);
  app.use(`${prefix}/appointment`, appointmentRouter);
  app.use(`${prefix}/ai`, aiRouter);
  app.get(`${prefix}/health`, readyHandler);
};

mountApi("/api/v1");
mountApi();

app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl.split("?")[0]}` });
});

app.use(errorHandler);


export default app;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  dbConnection().then(() => {
    app.listen(process.env.PORT || 5000, () => {
      console.log(`Server is running on port ${process.env.PORT || 5000}`);
    });
  }).catch((err) => {
    console.error("Failed to connect to database:", err);
    process.exitCode = 1;
  });
}
