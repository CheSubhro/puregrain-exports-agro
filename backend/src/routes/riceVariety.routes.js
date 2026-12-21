import { Router } from "express";

import {
    createRiceVariety,
    getAllRiceVarieties,
    getRiceVarietyById,
    updateRiceVariety,
    deleteRiceVariety,
    getPublicRiceVarieties,
    getPublicRiceVarietyBySlug,
    getRiceVarietyStats,
} from "../controllers/riceVariety.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

import { ROLES } from "../config/roles.js";

import { validate } from "../utils/Validation.js";

import {
    createRiceVarietySchema,
    updateRiceVarietySchema,
    riceVarietyIdSchema,
    getRiceVarietiesQuerySchema,
    publicRiceVarietiesQuerySchema,
    publicRiceVarietySlugSchema,
} from "../validators/riceVariety.validators.js";

const router = Router();

// --------------------------------------------------
// PUBLIC WEBSITE ROUTES
// --------------------------------------------------

router.get("/public", validate(publicRiceVarietiesQuerySchema), getPublicRiceVarieties);

router.get("/public/:slug", validate(publicRiceVarietySlugSchema), getPublicRiceVarietyBySlug);

// --------------------------------------------------
// ADMIN PANEL ROUTES
// --------------------------------------------------

router.use(verifyJWT);

// Get all rice varieties
router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(getRiceVarietiesQuerySchema),
    getAllRiceVarieties,
);

// Rice variety statistics
router.get("/stats", authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF), getRiceVarietyStats);

// Create rice variety
router.post(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    validate(createRiceVarietySchema),
    createRiceVariety,
);

// Get rice variety by ID
router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(riceVarietyIdSchema),
    getRiceVarietyById,
);

// Update rice variety
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    validate(updateRiceVarietySchema),
    updateRiceVariety,
);

// Delete rice variety
router.delete(
    "/:id",
    authorizeRoles(ROLES.ADMIN),
    validate(riceVarietyIdSchema),
    deleteRiceVariety,
);

export default router;
