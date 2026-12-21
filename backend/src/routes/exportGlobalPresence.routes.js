
import { Router } from "express";

import {
    createExportGlobalPresence,
    getExportGlobalPresence,
    getExportGlobalPresenceById,
    updateExportGlobalPresence,
    deleteExportGlobalPresence,
    getPublicExportGlobalPresence,
    getExportGlobalPresenceStats,
} from "../controllers/exportGlobalPresence.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";
import { ROLES } from "../config/roles.js";
import { validate } from "../utils/Validation.js";

import {
    createExportGlobalPresenceSchema,
    updateExportGlobalPresenceSchema,
    exportGlobalPresenceIdSchema,
} from "../validators/exportGlobalPresence.validators.js";

const router = Router();

// PUBLIC ROUTE
router.get("/public", getPublicExportGlobalPresence);

// PROTECTED ROUTES
router.use(verifyJWT);

// ADMIN & MANAGER & STAFF: READ
router.get(
    "/stats",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    getExportGlobalPresenceStats
);

router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    getExportGlobalPresence
);

router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(exportGlobalPresenceIdSchema),
    getExportGlobalPresenceById
);

// ADMIN & MANAGER: CREATE
router.post(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    validate(createExportGlobalPresenceSchema),
    createExportGlobalPresence
);

// ADMIN & MANAGER: UPDATE
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    validate(updateExportGlobalPresenceSchema),
    updateExportGlobalPresence
);

// ADMIN ONLY: DELETE
router.delete(
    "/:id",
    authorizeRoles(ROLES.ADMIN),
    validate(exportGlobalPresenceIdSchema),
    deleteExportGlobalPresence
);

export default router;
