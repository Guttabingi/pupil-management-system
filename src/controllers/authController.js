
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

// Staff login
export const loginStaff = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        const result = await pool.query(
            `SELECT id, full_name, email, password_hash, role, is_active
             FROM staff_users
             WHERE LOWER(email) = LOWER($1)`,
            [email.trim()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const staff = result.rows[0];

        if (!staff.is_active) {
            return res.status(403).json({
                success: false,
                message: 'Your account is inactive. Contact the administrator.'
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            staff.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            { sub: String(staff.id) },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
        );

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            staff: {
                id: staff.id,
                full_name: staff.full_name,
                email: staff.email,
                role: staff.role
            }
        });

    } catch (error) {
        console.error('Staff login error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'An error occurred during login'
        });
    }
};

// Administrator creates staff accounts
export const registerStaff = async (req, res) => {
    try {
        const { full_name, email, password, role } = req.body;

        if (!full_name || !email || !password || !role) {
            return res.status(400).json({
                success: false,
                message: 'Full name, email, password and role are required'
            });
        }

        const allowedRoles = [
            'administrator',
            'headteacher',
            'teacher',
            'bursar'
        ];

        if (!allowedRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid staff role'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 8 characters'
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO staff_users
             (full_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, full_name, email, role, is_active, created_at`,
            [full_name.trim(), email.trim().toLowerCase(), passwordHash, role]
        );

        return res.status(201).json({
            success: true,
            message: 'Staff account created successfully',
            staff: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'A staff account with this email already exists'
            });
        }

        console.error('Staff registration error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'An error occurred while creating the staff account'
        });
    }
};
