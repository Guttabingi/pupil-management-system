import enrollmentRoutes from './routes/enrollmentRoutes.js';
import classRoutes from './routes/classRoutes.js';
import academicRoutes from './routes/academicRoutes.js';
import guardianRoutes from './routes/guardianRoutes.js';
import pupilRoutes from './routes/pupilRoutes.js';
import authRoutes from './routes/authRoutes.js';
import pool from './config/db.js';
import express from 'express';
import dotenv from 'dotenv';
import feeRoutes from './routes/feeRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import aiRoutes from './routes/aiRoutes.js';

// Load environment variables
dotenv.config();

// Initialize Express
const app = express();

// Middleware to parse JSON request bodies
app.use(express.json());
app.use('/pms/v1/auth', authRoutes);
app.use('/pms/v1/pupils', pupilRoutes);
app.use('/pms/v1/guardians', guardianRoutes);
app.use('/pms/v1/academic', academicRoutes);
app.use('/pms/v1/classes', classRoutes);
app.use('/pms/v1/enrollments', enrollmentRoutes);
app.use('/pms/v1/fees', feeRoutes);
app.use('/pms/v1/payments', paymentRoutes);
app.use('/pms/v1/audit-logs', auditRoutes);
app.use('/pms/v1/reports', reportRoutes);
app.use('/pms/v1/ai', aiRoutes);

// Define the server port
const PORT = process.env.PORT || 3000;

// Welcome route
app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Welcome to the Pupil Management System API',
        version: '1.0.0'
    });
});

// Health check route
app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'PMS API is running'
    });
});
// Test database connection
app.get('/db-test', async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW()');

        res.status(200).json({
            success: true,
            message: 'Database connection successful',
            databaseTime: result.rows[0].now
        });

    } catch (error) {
        console.error('Database connection failed:', error.message);

        res.status(500).json({
            success: false,
            message: 'Database connection failed'
        });
    }
});

// Start the server
app.listen(PORT, () => {
    console.log(`PMS API running on http://localhost:${PORT}`);
});
