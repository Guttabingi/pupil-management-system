
import pool from '../config/db.js';

// Create a class
export const createClass = async (req, res) => {
    try {
        const { class_name, description, capacity } = req.body;

        if (!class_name || !class_name.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Class name is required'
            });
        }

        if (
            capacity !== undefined &&
            capacity !== null &&
            (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Capacity must be a positive whole number'
            });
        }

        const result = await pool.query(
            `INSERT INTO classes (class_name, description, capacity)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [
                class_name.trim(),
                description?.trim() || null,
                capacity ?? null
            ]
        );

        return res.status(201).json({
            success: true,
            message: 'Class created successfully',
            class: result.rows[0]
        });

    } catch (error) {
        console.error('Create class error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to create class'
        });
    }
};

// Get all classes
export const getClasses = async (req, res) => {
    try {
        const { is_active } = req.query;

        if (
            is_active !== undefined &&
            !['true', 'false'].includes(is_active)
        ) {
            return res.status(400).json({
                success: false,
                message: 'is_active must be true or false'
            });
        }

        const result = await pool.query(
            `SELECT
                c.*,
                COUNT(e.id) FILTER (WHERE e.status = 'active') AS active_enrollments
             FROM classes c
             LEFT JOIN enrollments e ON e.class_id = c.id
             WHERE ($1::boolean IS NULL OR c.is_active = $1)
             GROUP BY c.id
             ORDER BY c.class_name ASC`,
            [is_active === undefined ? null : is_active === 'true']
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            classes: result.rows
        });

    } catch (error) {
        console.error('Get classes error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve classes'
        });
    }
};

// Get one class
export const getClassById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID'
            });
        }

        const result = await pool.query(
            `SELECT
                c.*,
                COUNT(e.id) FILTER (WHERE e.status = 'active') AS active_enrollments
             FROM classes c
             LEFT JOIN enrollments e ON e.class_id = c.id
             WHERE c.id = $1
             GROUP BY c.id`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        return res.status(200).json({
            success: true,
            class: result.rows[0]
        });

    } catch (error) {
        console.error('Get class error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve class'
        });
    }
};

// Update class details
export const updateClass = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID'
            });
        }

        const allowedFields = [
            'class_name',
            'description',
            'capacity'
        ];

        const updates = Object.entries(req.body)
            .filter(([key]) => allowedFields.includes(key));

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid class fields provided'
            });
        }

        if (updates.some(([key]) => key === 'class_name') &&
            !String(req.body.class_name).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Class name cannot be empty'
            });
        }

        if (updates.some(([key]) => key === 'capacity') &&
            req.body.capacity !== null &&
            (!Number.isInteger(Number(req.body.capacity)) ||
                Number(req.body.capacity) <= 0)) {
            return res.status(400).json({
                success: false,
                message: 'Capacity must be a positive whole number or null'
            });
        }

        const values = updates.map(([key, value]) => {
            if (key === 'class_name') return String(value).trim();
            if (key === 'description') return value?.trim() || null;
            return value;
        });

        const setClause = updates.map(
            ([key], index) => `${key} = $${index + 1}`
        );

        values.push(id);

        const result = await pool.query(
            `UPDATE classes
             SET ${setClause.join(', ')}
             WHERE id = $${values.length}
             RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Class updated successfully',
            class: result.rows[0]
        });

    } catch (error) {
        console.error('Update class error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update class'
        });
    }
};

// Activate or deactivate a class
export const updateClassStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID'
            });
        }

        if (typeof is_active !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: 'is_active must be true or false'
            });
        }

        const result = await pool.query(
            `UPDATE classes
             SET is_active = $1
             WHERE id = $2
             RETURNING *`,
            [is_active, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Class not found'
            });
        }

        return res.status(200).json({
            success: true,
            message: `Class ${is_active ? 'activated' : 'deactivated'} successfully`,
            class: result.rows[0]
        });

    } catch (error) {
        console.error('Update class status error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update class status'
        });
    }
};
