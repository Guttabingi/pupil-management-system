
import express from 'express';

import {
    createFeeStructure,
    getFeeStructures,
    updateFeeStructure,
    assignFeeToPupil,
    getPupilFeeCharges
} from '../controllers/feeController.js';

import { authenticateStaff } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(authenticateStaff);

// Fee structure management
router.get('/structures', getFeeStructures);

router.post(
    '/structures',
    authorizeRoles('administrator', 'headteacher', 'bursar'),
    createFeeStructure
);

router.put(
    '/structures/:id',
    authorizeRoles('administrator', 'headteacher', 'bursar'),
    updateFeeStructure
);

// Assign fees to pupils
router.post(
    '/charges',
    authorizeRoles('administrator', 'headteacher', 'bursar'),
    assignFeeToPupil
);

// View pupil fee charges and balances
router.get('/pupil/:pupilId/charges', getPupilFeeCharges);

export default router;
