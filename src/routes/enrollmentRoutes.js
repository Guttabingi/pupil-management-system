
import express from 'express';

import {
    createEnrollment,
    getEnrollments,
    getEnrollmentById,
    updateEnrollmentStatus,
    getPupilEnrollmentHistory
} from '../controllers/enrollmentController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// View all enrollments
router.get('/', getEnrollments);

// View a pupil's enrollment history
router.get('/pupil/:pupilId/history', getPupilEnrollmentHistory);

// View one enrollment
router.get('/:id', getEnrollmentById);

// Create enrollment
router.post(
    '/',
    authorizeRoles('administrator', 'headteacher', 'teacher'),
    createEnrollment
);

// Update enrollment status
router.patch(
    '/:id/status',
    authorizeRoles('administrator', 'headteacher'),
    updateEnrollmentStatus
);

export default router;
