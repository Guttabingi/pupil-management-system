
import express from 'express';

import {
    recordPayment,
    allocatePayment,
    getPayments,
    getPaymentById,
    getPupilPayments
} from '../controllers/paymentController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// View payment records.
router.get('/', getPayments);

// View payments for a particular pupil.
router.get('/pupil/:pupilId', getPupilPayments);

// Record a payment.
router.post(
    '/',
    authorizeRoles('administrator', 'headteacher', 'bursar'),
    recordPayment
);

// Allocate a payment to fee charges.
router.post(
    '/:id/allocations',
    authorizeRoles('administrator', 'headteacher', 'bursar'),
    allocatePayment
);

// View one payment and its allocation details.
router.get('/:id', getPaymentById);

export default router;
