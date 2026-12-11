
import express from 'express';

import { getAuditLogs } from '../controllers/auditController.js';
import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// Only administrators and headteachers can view audit logs
router.get(
    '/',
    authorizeRoles('administrator', 'headteacher'),
    getAuditLogs
);

export default router;
