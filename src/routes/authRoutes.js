
import express from 'express';
import {
    loginStaff,
    registerStaff
} from '../controllers/authController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

// Staff login
router.post('/login', loginStaff);

// Administrator-only staff registration
router.post(
    '/staff',
    authenticateStaff,
    authorizeRoles('administrator'),
    registerStaff
);

export default router;
