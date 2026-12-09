
import pool from '../config/db.js';

// Create an academic year
export const createAcademicYear = async (req, res) => {
    try {
        const { year_name, start_date, end_date, is_current } = req.body;

        if (!year_name || !start_date || !end_date) {
            return res.status(400).json({
                success: false,
                message: 'Year name, start date and end date are required'
            });
        }

        if (new Date(start_date) >= new Date(end_date)) {
            return res.status(400).json({
                success: false,
                message: 'End date must be after start date'
            });
        }

        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            if (is_current === true) {
                await client.query(
                    'UPDATE academic_years SET is_current = false WHERE is_current = true'
                );
            }

            const result = await client.query(
                `INSERT INTO academic_years
                 (year_name, start_date, end_date, is_current)
                 VALUES ($1, $2, $3, $4)
                 RETURNING *`,
                [year_name.trim(), start_date, end_date, is_current === true]
            );

            await client.query('COMMIT');

            return res.status(201).json({
                success: true,
                message: 'Academic year created successfully',
                academicYear: result.rows[0]
            });

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'An academic year with this name already exists'
            });
        }

        console.error('Create academic year error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to create academic year'
        });
    }
};

// Get all academic years
export const getAcademicYears = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT * FROM academic_years
             ORDER BY start_date DESC`
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            academicYears: result.rows
        });

    } catch (error) {
        console.error('Get academic years error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve academic years'
        });
    }
};

// Set an academic year as current
export const setCurrentAcademicYear = async (req, res) => {
    const client = await pool.connect();

    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid academic year ID'
            });
        }

        await client.query('BEGIN');

        const year = await client.query(
            'SELECT id FROM academic_years WHERE id = $1 FOR UPDATE',
            [id]
        );

        if (year.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                message: 'Academic year not found'
            });
        }

        await client.query(
            'UPDATE academic_years SET is_current = false WHERE is_current = true'
        );

        const result = await client.query(
            `UPDATE academic_years
             SET is_current = true
             WHERE id = $1
             RETURNING *`,
            [id]
        );

        await client.query('COMMIT');

        return res.status(200).json({
            success: true,
            message: 'Current academic year updated successfully',
            academicYear: result.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');

        console.error('Set current academic year error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update current academic year'
        });

    } finally {
        client.release();
    }
};


// Create a term
export const createTerm = async (req, res) => {
    try {
        const { academic_year_id, term_name, start_date, end_date } = req.body;

        if (!academic_year_id || !term_name || !start_date || !end_date) {
            return res.status(400).json({
                success: false,
                message: 'Academic year, term name, start date and end date are required'
            });
        }

        if (!/^\d+$/.test(String(academic_year_id))) {
            return res.status(400).json({
                success: false,
                message: 'Invalid academic year ID'
            });
        }

        if (new Date(start_date) >= new Date(end_date)) {
            return res.status(400).json({
                success: false,
                message: 'End date must be after start date'
            });
        }

        const year = await pool.query(
    `SELECT
        TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
        TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
     FROM academic_years
     WHERE id = $1`,
    [academic_year_id]
);

        if (year.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Academic year not found'
            });
        }

        const yearStart = year.rows[0].start_date;
const yearEnd = year.rows[0].end_date;

if (start_date < yearStart || end_date > yearEnd) {
            return res.status(400).json({
                success: false,
                message: 'Term dates must fall within the academic year dates'
            });
        }

        const result = await pool.query(
            `INSERT INTO terms
             (academic_year_id, term_name, start_date, end_date)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [academic_year_id, term_name.trim(), start_date, end_date]
        );

        return res.status(201).json({
            success: true,
            message: 'Term created successfully',
            term: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'This term already exists for the academic year'
            });
        }

        console.error('Create term error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to create term'
        });
    }
};

// Get terms, optionally filtered by academic year
export const getTerms = async (req, res) => {
    try {
        const { academic_year_id } = req.query;

        if (
            academic_year_id &&
            !/^\d+$/.test(academic_year_id)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid academic year ID'
            });
        }

        const result = await pool.query(
            `SELECT t.*, a.year_name
             FROM terms t
             JOIN academic_years a ON a.id = t.academic_year_id
             WHERE ($1::bigint IS NULL OR t.academic_year_id = $1)
             ORDER BY t.start_date ASC`,
            [academic_year_id || null]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            terms: result.rows
        });

    } catch (error) {
        console.error('Get terms error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve terms'
        });
    }
};
