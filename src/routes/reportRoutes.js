
import express from 'express';

import {
    getOutstandingBalances,
    getPaymentReport,
    getFinancialSummary
} from '../controllers/reportController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);
router.use(authorizeRoles('administrator', 'headteacher', 'bursar'));

router.get('/outstanding-balances', getOutstandingBalances);
router.get('/payments', getPaymentReport);
router.get('/financial-summary', getFinancialSummary);

export default router;
