import { Router } from "express";

import {
    createDemo,
    getAllDemos,
    getDemoById,
    updateDemo,
    deleteDemo,
    getDemoStats,
} from "../controllers/demo.controller.js";

import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

// All demo routes require authentication
router.use(verifyJWT);

// Create Demo
router.post("/", upload.single("image"), createDemo);

// Get All Demos
router.get("/", getAllDemos);

// Get Demo Statistics
router.get("/stats", getDemoStats);

// Get Single Demo
router.get("/:id", getDemoById);

// Update Demo
router.patch("/:id", upload.single("image"), updateDemo);

// Delete Demo
router.delete("/:id", deleteDemo);

export default router;
