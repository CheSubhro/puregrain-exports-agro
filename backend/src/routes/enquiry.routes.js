import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

import { validate } from "../utils/Validation.js";
import { ROLES } from "../config/roles.js";

import {
    createEnquirySchema,
    updateEnquirySchema,
    enquiryIdSchema,
    getEnquiriesQuerySchema,
    createContactMessageSchema
} from "../validators/enquiry.validators.js";

import {
    createEnquiry,
    getAllEnquiries,
    getEnquiryById,
    updateEnquiry,
    deleteEnquiry,
    getEnquiryStats,
    createContactMessage,
} from "../controllers/enquiry.controller.js";

const router = Router();

// Public: Website enquiry submission
router.post(
    "/public",
    validate(createEnquirySchema),
    createEnquiry,
);

// Public Contact & Messages
router.post(
    "/public/contact",
    validate(createContactMessageSchema),
    createContactMessage
);

// All routes below require authentication
router.use(verifyJWT);

// Admin / Manager / Staff: Read access
router.get(
    "/stats",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    getEnquiryStats,
);

router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(getEnquiriesQuerySchema),
    getAllEnquiries,
);

router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(enquiryIdSchema),
    getEnquiryById,
);

// Admin / Manager: Update
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    validate(enquiryIdSchema),
    validate(updateEnquirySchema),
    updateEnquiry,
);

// Admin only: Delete
router.delete(
    "/:id",
    authorizeRoles(ROLES.ADMIN),
    validate(enquiryIdSchema),
    deleteEnquiry,
);

export default router;