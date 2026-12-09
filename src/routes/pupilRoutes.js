
import express from 'express';

import {
    registerPupil,
    getPupils,
    getPupilById,
    updatePupil
} from '../controllers/pupilController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

// All pupil routes require staff authentication
router.use(authenticateStaff);

// Register pupil
router.post(
    '/',
    authorizeRoles('administrator', 'headteacher', 'teacher'),
    registerPupil
);

// View and search pupils
router.get('/', getPupils);

// View one pupil
router.get('/:id', getPupilById);

// Update pupil
router.put(
    '/:id',
    authorizeRoles('administrator', 'headteacher', 'teacher'),
    updatePupil
);

export default router;
