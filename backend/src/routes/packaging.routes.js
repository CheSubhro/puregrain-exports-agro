import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

import { validate } from "../utils/Validation.js";

import { ROLES } from "../config/roles.js";

import {
    createPackagingSchema,
    updatePackagingSchema,
    packagingIdSchema,
    getPackagingsQuerySchema,
    publicPackagingsQuerySchema,
    publicPackagingSlugSchema,
} from "../validators/packaging.validators.js";

import {
    createPackaging,
    getAllPackagings,
    getPackagingById,
    updatePackaging,
    deletePackaging,
    getPublicPackagings,
    getPublicPackagingBySlug,
    getPackagingStats,
} from "../controllers/packaging.controller.js";

const router = Router();

// ========================================
// PUBLIC ROUTES
// ========================================

// Get all active packagings
router.get("/public", validate(publicPackagingsQuerySchema), getPublicPackagings);

// Get active packaging details by slug
router.get("/public/:slug", validate(publicPackagingSlugSchema), getPublicPackagingBySlug);

// ========================================
// PROTECTED ADMIN ROUTES
// ========================================

router.use(verifyJWT);

// Get packaging statistics
router.get("/stats", authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF), getPackagingStats);

// Get all packagings
router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(getPackagingsQuerySchema),
    getAllPackagings,
);

// Create packaging
router.post(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.single("image"),
    validate(createPackagingSchema),
    createPackaging,
);

// Get packaging by ID
router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(packagingIdSchema),
    getPackagingById,
);

// Update packaging
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.single("image"),
    validate(updatePackagingSchema),
    updatePackaging,
);

// Delete packaging
router.delete("/:id", authorizeRoles(ROLES.ADMIN), validate(packagingIdSchema), deletePackaging);

export default router;
