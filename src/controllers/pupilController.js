
import pool from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';

// Register a pupil
export const registerPupil = async (req, res) => {
    try {
        const {
            admission_number,
            first_name,
            middle_name,
            last_name,
            gender,
            date_of_birth,
            admission_date,
            address
        } = req.body;

        if (!admission_number || !first_name || !last_name) {
            return res.status(400).json({
                success: false,
                message: 'Admission number, first name and last name are required'
            });
        }

        const result = await pool.query(
            `INSERT INTO pupils (
                admission_number, first_name, middle_name, last_name,
                gender, date_of_birth, admission_date, address
            )
            VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::date, CURRENT_DATE), $8)
            RETURNING *`,
            [
                admission_number.trim(),
                first_name.trim(),
                middle_name?.trim() || null,
                last_name.trim(),
                gender || null,
                date_of_birth || null,
                admission_date || null,
                address || null
            ]
        );
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'PUPIL_REGISTERED',
    entityType: 'pupil',
    entityId: result.rows[0].id,
    details: {
        admission_number: result.rows[0].admission_number,
        pupil_name: `${result.rows[0].first_name} ${result.rows[0].last_name}`
    }
});

        return res.status(201).json({
            success: true,
            message: 'Pupil registered successfully',
            pupil: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Admission number already exists'
            });
        }

        console.error('Pupil registration error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to register pupil'
        });
    }
};

// View and search pupils
export const getPupils = async (req, res) => {
    try {
        const { search, status } = req.query;

        const result = await pool.query(
            `SELECT * FROM pupils
             WHERE (
                $1::text IS NULL OR
                admission_number ILIKE '%' || $1 || '%' OR
                first_name ILIKE '%' || $1 || '%' OR
                middle_name ILIKE '%' || $1 || '%' OR
                last_name ILIKE '%' || $1 || '%'
             )
             AND ($2::text IS NULL OR status = $2)
             ORDER BY created_at DESC`,
            [search || null, status || null]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            pupils: result.rows
        });

    } catch (error) {
        console.error('Get pupils error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve pupils'
        });
    }
};

// View one pupil
export const getPupilById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pupil ID'
            });
        }

        const result = await pool.query(
            'SELECT * FROM pupils WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Pupil not found'
            });
        }

        return res.status(200).json({
            success: true,
            pupil: result.rows[0]
        });

    } catch (error) {
        console.error('Get pupil error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve pupil'
        });
    }
};

// Update pupil details
export const updatePupil = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pupil ID'
            });
        }

        const allowedFields = [
            'admission_number',
            'first_name',
            'middle_name',
            'last_name',
            'gender',
            'date_of_birth',
            'admission_date',
            'address',
            'status'
        ];

        const updates = Object.entries(req.body)
            .filter(([key]) => allowedFields.includes(key));

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid fields provided for update'
            });
        }
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'PUPIL_UPDATED',
    entityType: 'pupil',
    entityId: result.rows[0].id,
    details: {
        updated_fields: updates.map(([key]) => key)
    }
});

        const values = updates.map(([, value]) => value);
        const setClause = updates.map(
            ([key], index) => `${key} = $${index + 1}`
        );

        values.push(id);

        const result = await pool.query(
            `UPDATE pupils
             SET ${setClause.join(', ')}, updated_at = CURRENT_TIMESTAMP
             WHERE id = $${values.length}
             RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Pupil not found'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Pupil updated successfully',
            pupil: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Admission number already exists'
            });
        }

        console.error('Update pupil error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update pupil'
        });
    }
};
