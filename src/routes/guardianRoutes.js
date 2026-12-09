
import express from 'express';

import {
    registerGuardian,
    getGuardians,
    updateGuardian,
    linkGuardianToPupil,
    getPupilGuardians
} from '../controllers/guardianController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// Register guardian
router.post(
    '/',
    authorizeRoles('administrator', 'headteacher', 'teacher'),
    registerGuardian
);

// View and search guardians
router.get('/', getGuardians);

// Update guardian
router.put(
    '/:id',
    authorizeRoles('administrator', 'headteacher', 'teacher'),
    updateGuardian
);

// Link guardian to pupil
router.post(
    '/pupil/:pupilId',
    authorizeRoles('administrator', 'headteacher', 'teacher'),
    linkGuardianToPupil
);

// View guardians of a pupil
router.get('/pupil/:pupilId', getPupilGuardians);

export default router;
