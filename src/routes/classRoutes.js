
import express from 'express';

import {
    createClass,
    getClasses,
    getClassById,
    updateClass,
    updateClassStatus
} from '../controllers/classController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// View classes
router.get('/', getClasses);
router.get('/:id', getClassById);

// Create a class
router.post(
    '/',
    authorizeRoles('administrator', 'headteacher'),
    createClass
);

// Update class details
router.put(
    '/:id',
    authorizeRoles('administrator', 'headteacher'),
    updateClass
);

// Activate or deactivate a class
router.patch(
    '/:id/status',
    authorizeRoles('administrator', 'headteacher'),
    updateClassStatus
);

export default router;
