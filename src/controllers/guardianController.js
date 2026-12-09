
import pool from '../config/db.js';

// Register a guardian
export const registerGuardian = async (req, res) => {
    try {
        const { full_name, relationship, phone, email, address } = req.body;

        if (!full_name?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Guardian full name is required'
            });
        }

        const result = await pool.query(
            `INSERT INTO guardians
             (full_name, relationship, phone, email, address)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                full_name.trim(),
                relationship || null,
                phone || null,
                email?.trim().toLowerCase() || null,
                address || null
            ]
        );

        return res.status(201).json({
            success: true,
            message: 'Guardian registered successfully',
            guardian: result.rows[0]
        });

    } catch (error) {
        console.error('Guardian registration error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to register guardian'
        });
    }
};

// View and search guardians
export const getGuardians = async (req, res) => {
    try {
        const { search } = req.query;

        const result = await pool.query(
            `SELECT * FROM guardians
             WHERE $1::text IS NULL
                OR full_name ILIKE '%' || $1 || '%'
                OR phone ILIKE '%' || $1 || '%'
                OR email ILIKE '%' || $1 || '%'
             ORDER BY id DESC`,
            [search || null]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            guardians: result.rows
        });

    } catch (error) {
        console.error('Get guardians error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve guardians'
        });
    }
};

// Update guardian details
export const updateGuardian = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid guardian ID'
            });
        }

        const allowedFields = [
            'full_name',
            'relationship',
            'phone',
            'email',
            'address'
        ];

        const updates = Object.entries(req.body)
            .filter(([key]) => allowedFields.includes(key));

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid fields provided for update'
            });
        }

        const values = updates.map(([key, value]) =>
            key === 'email' && value
                ? value.trim().toLowerCase()
                : value
        );

        const setClause = updates.map(
            ([key], index) => `${key} = $${index + 1}`
        );

        values.push(id);

        const result = await pool.query(
            `UPDATE guardians
             SET ${setClause.join(', ')}
             WHERE id = $${values.length}
             RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Guardian not found'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Guardian updated successfully',
            guardian: result.rows[0]
        });

    } catch (error) {
        console.error('Update guardian error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update guardian'
        });
    }
};

// Link a guardian to a pupil
export const linkGuardianToPupil = async (req, res) => {
    const client = await pool.connect();

    try {
        const { pupilId } = req.params;
        const { guardian_id, is_primary = false } = req.body;

        if (!/^\d+$/.test(pupilId) ||
            !guardian_id ||
            !/^\d+$/.test(String(guardian_id)) ||
            typeof is_primary !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: 'Valid pupil ID, guardian ID and primary status are required'
            });
        }

        await client.query('BEGIN');

        // Confirm pupil exists
        const pupil = await client.query(
            'SELECT id FROM pupils WHERE id = $1',
            [pupilId]
        );

        if (pupil.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Pupil not found'
            });
        }

        // Confirm guardian exists
        const guardian = await client.query(
            'SELECT id FROM guardians WHERE id = $1',
            [guardian_id]
        );

        if (guardian.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Guardian not found'
            });
        }

        // A pupil can have only one primary guardian
        if (is_primary) {
            await client.query(
                `UPDATE pupil_guardians
                 SET is_primary = false
                 WHERE pupil_id = $1`,
                [pupilId]
            );
        }

        const result = await client.query(
            `INSERT INTO pupil_guardians (pupil_id, guardian_id, is_primary)
             VALUES ($1, $2, $3)
             ON CONFLICT (pupil_id, guardian_id)
             DO UPDATE SET is_primary = EXCLUDED.is_primary
             RETURNING *`,
            [pupilId, guardian_id, is_primary]
        );

        await client.query('COMMIT');

        return res.status(201).json({
            success: true,
            message: 'Guardian linked to pupil successfully',
            relationship: result.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');

        console.error('Link guardian error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to link guardian to pupil'
        });

    } finally {
        client.release();
    }
};

// View guardians linked to a pupil
export const getPupilGuardians = async (req, res) => {
    try {
        const { pupilId } = req.params;

        if (!/^\d+$/.test(pupilId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pupil ID'
            });
        }

        const result = await pool.query(
            `SELECT g.*, pg.is_primary
             FROM pupil_guardians pg
             JOIN guardians g ON g.id = pg.guardian_id
             WHERE pg.pupil_id = $1
             ORDER BY pg.is_primary DESC, g.full_name`,
            [pupilId]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            guardians: result.rows
        });

    } catch (error) {
        console.error('Get pupil guardians error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve pupil guardians'
        });
    }
};
