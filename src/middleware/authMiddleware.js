
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

export const authenticateStaff = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: 'Authentication token is required'
            });
        }

        const token = authHeader.split(' ')[1];

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const result = await pool.query(
            `SELECT id, full_name, email, role, is_active
             FROM staff_users
             WHERE id = $1`,
            [decoded.sub]
        );

        if (result.rows.length === 0 || !result.rows[0].is_active) {
            return res.status(401).json({
                success: false,
                message: 'Staff account not found or inactive'
            });
        }

        req.staff = result.rows[0];

        next();

    } catch (error) {
        if (error.name === 'JsonWebTokenError' ||
            error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                message: 'Invalid or expired authentication token'
            });
        }

        console.error('Authentication error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Authentication failed'
        });
    }
};
