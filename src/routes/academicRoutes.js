
import express from 'express';

import {
    createAcademicYear,
    getAcademicYears,
    setCurrentAcademicYear,
    createTerm,
    getTerms
} from '../controllers/academicController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// Academic year management
router.get('/years', getAcademicYears);

router.post(
    '/years',
    authorizeRoles('administrator', 'headteacher'),
    createAcademicYear
);

router.patch(
    '/years/:id/current',
    authorizeRoles('administrator', 'headteacher'),
    setCurrentAcademicYear
);

// Term management
router.get('/terms', getTerms);

router.post(
    '/terms',
    authorizeRoles('administrator', 'headteacher'),
    createTerm
);

export default router;
