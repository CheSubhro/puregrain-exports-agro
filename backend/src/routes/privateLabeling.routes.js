import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

import { validate } from "../utils/Validation.js";
import { ROLES } from "../config/roles.js";

import {
    createPrivateLabelingSchema,
    updatePrivateLabelingSchema,
    privateLabelingIdSchema,
    getPrivateLabelingsQuerySchema,
    publicPrivateLabelingsQuerySchema,
    publicPrivateLabelingSlugSchema,
    updatePrivateLabelingRequestSchema
} from "../validators/privateLabeling.validators.js";

import {
    createPrivateLabeling,
    getAllPrivateLabelings,
    getPrivateLabelingById,
    updatePrivateLabeling,
    deletePrivateLabeling,
    getPublicPrivateLabelings,
    getPublicPrivateLabelingBySlug,
    getPrivateLabelingStats,
} from "../controllers/privateLabeling.controller.js";

const router = Router();

// Public routes
router.get(
    "/public",
    validate(publicPrivateLabelingsQuerySchema),
    getPublicPrivateLabelings,
);

router.get(
    "/public/:slug",
    validate(publicPrivateLabelingSlugSchema),
    getPublicPrivateLabelingBySlug,
);

// Protected routes
router.use(verifyJWT);

// Read access
router.get(
    "/stats",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    getPrivateLabelingStats,
);

router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(getPrivateLabelingsQuerySchema),
    getAllPrivateLabelings,
);

router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(privateLabelingIdSchema),
    getPrivateLabelingById,
);

// Create
router.post(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.fields([
        { name: "mainImage", maxCount: 1 },
        { name: "galleryImages", maxCount: 10 },
    ]),
    validate(createPrivateLabelingSchema),
    createPrivateLabeling,
);

// Update
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.fields([
        { name: "mainImage", maxCount: 1 },
        { name: "galleryImages", maxCount: 10 },
    ]),
    validate(updatePrivateLabelingRequestSchema),
    updatePrivateLabeling,
);

// Delete
router.delete(
    "/:id",
    authorizeRoles(ROLES.ADMIN),
    validate(privateLabelingIdSchema),
    deletePrivateLabeling,
);

export default router;