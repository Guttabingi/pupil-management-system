
import express from 'express';
import { askAssistant } from '../controllers/aiController.js';
import { authenticateStaff } from '../middleware/authMiddleware.js';

const router = express.Router();

// All AI assistant requests require staff authentication
router.use(authenticateStaff);

router.post('/ask', askAssistant);

export default router;
