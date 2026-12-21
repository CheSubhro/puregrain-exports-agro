
import { Router } from "express";

import {
    createHomepage,
    getHomepage,
    getHomepageById,
    updateHomepage,
    deleteHomepage,
    getPublicHomepage,
    getHomepageStats,
} from "../controllers/homepage.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";
import { validate } from "../utils/Validation.js";

import {
    createHomepageSchema,
    updateHomepageRequestSchema,
    homepageIdSchema,
} from "../validators/homepage.validators.js";

const router = Router();

// ==========================================
// PUBLIC ROUTES
// ==========================================

// Get published Homepage
router.get("/public", getPublicHomepage);


// ==========================================
// PROTECTED ADMIN ROUTES
// ==========================================

router.use(verifyJWT);

// Homepage Statistics
router.get(
    "/stats",
    authorizeRoles("admin", "manager"),
    getHomepageStats
);

// Get Homepage
router.get(
    "/",
    authorizeRoles("admin", "manager", "staff"),
    getHomepage
);

// Create Homepage
router.post(
    "/",
    authorizeRoles("admin", "manager"),
    upload.fields([
        { name: "heroImages", maxCount: 10 },
        { name: "companyIntroductionImage", maxCount: 1 },
        { name: "featuredCategoriesImage", maxCount: 1 },
        { name: "featuredProductsImage", maxCount: 1 },
        { name: "whyChooseUsImage", maxCount: 1 },
        { name: "manufacturingOverviewImage", maxCount: 1 },
        { name: "qualityAssuranceImage", maxCount: 1 },
        { name: "exportOverviewImage", maxCount: 1 },
        { name: "callToActionImage", maxCount: 1 },
        { name: "ogImage", maxCount: 1 },
    ]),
    validate(createHomepageSchema),
    createHomepage
);

// Update Homepage
router.patch(
    "/:id",
    authorizeRoles("admin", "manager"),
    upload.fields([
        { name: "heroImages", maxCount: 10 },
        { name: "companyIntroductionImage", maxCount: 1 },
        { name: "featuredCategoriesImage", maxCount: 1 },
        { name: "featuredProductsImage", maxCount: 1 },
        { name: "whyChooseUsImage", maxCount: 1 },
        { name: "manufacturingOverviewImage", maxCount: 1 },
        { name: "qualityAssuranceImage", maxCount: 1 },
        { name: "exportOverviewImage", maxCount: 1 },
        { name: "callToActionImage", maxCount: 1 },
        { name: "ogImage", maxCount: 1 },
    ]),
    validate(updateHomepageRequestSchema),
    updateHomepage
);

// Delete Homepage
router.delete(
    "/:id",
    authorizeRoles("admin"),
    validate(homepageIdSchema),
    deleteHomepage
);

// Get Homepage by ID
router.get(
    "/:id",
    authorizeRoles("admin", "manager", "staff"),
    validate(homepageIdSchema),
    getHomepageById
);

export default router;
