import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import hpp from "hpp";
import { csrfTokenHandler, doubleCsrfProtection } from "./middlewares/csrf.middleware.js";
import userRouter from "./routes/user.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import riceVarietyRoutes from "./routes/riceVariety.routes.js";
import packagingRoutes from "./routes/packaging.routes.js";
import enquiryRoutes from "./routes/enquiry.routes.js";
import privateLabelingRoutes from "./routes/privateLabeling.routes.js";
import exportGlobalPresenceRoutes from "./routes/exportGlobalPresence.routes.js";


const app = express();

app.set("trust proxy", 1);

// Build trusted origin list
const allowedOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests without an Origin header
        // Example: Postman, Bruno, or server-to-server requests
        if (!origin) {
            return callback(null, true);
        }

        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        // Do not grant CORS access to untrusted origins
        return callback(null, false);
    },

    credentials: true,

    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],

    optionsSuccessStatus: 204,
};

app.use(helmet());

// CORS must be registered before routes
app.use(cors(corsOptions));

const limiter = rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX) || 100,
    standardHeaders: true,
    legacyHeaders: false,
});

app.use("/api", limiter);

app.use(compression());
app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(hpp());
app.use(express.static("public"));
app.use(cookieParser());

// Public endpoint to obtain a CSRF token
app.get("/api/v1/auth/csrf-token", csrfTokenHandler);

// Protect all state-changing API requests registered after this point
app.use("/api/v1", doubleCsrfProtection);

app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});

// Routes declaration
app.use("/api/v1/users", userRouter);
app.use("/api/v1/categories", categoryRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/rice-varieties", riceVarietyRoutes);
app.use("/api/v1/packagings", packagingRoutes);
app.use("/api/v1/enquiries", enquiryRoutes);
app.use("/api/v1/private-labelings", privateLabelingRoutes);
app.use("/api/v1/export-global-presence", exportGlobalPresenceRoutes);

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

// Central error handler
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    const isProd = process.env.NODE_ENV === "production";

    res.status(statusCode).json({
        success: false,
        message: err.message || "Internal Server Error",
        ...(isProd ? {} : { stack: err.stack }),
    });
});

export { app };
