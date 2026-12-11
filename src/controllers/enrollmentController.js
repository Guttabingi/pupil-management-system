import pool from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';


// Enroll a pupil into a class for an academic term
export const createEnrollment = async (req, res) => {
    const client = await pool.connect();

    try {
        const {
            pupil_id,
            class_id,
            academic_year_id,
            term_id,
            enrollment_date
        } = req.body;

        // Validate required fields
        if (!pupil_id || !class_id || !academic_year_id || !term_id) {
            return res.status(400).json({
                success: false,
                message: 'Pupil, class, academic year and term are required'
            });
        }

        // Validate IDs
        const ids = [pupil_id, class_id, academic_year_id, term_id];

        if (ids.some(id => !/^\d+$/.test(String(id)))) {
            return res.status(400).json({
                success: false,
                message: 'All IDs must be valid positive integers'
            });
        }

        await client.query('BEGIN');

        // Check that the pupil exists and is active
        const pupil = await client.query(
            `SELECT id, status
             FROM pupils
             WHERE id = $1
             FOR UPDATE`,
            [pupil_id]
        );

        if (pupil.rows.length === 0 || pupil.rows[0].status !== 'active') {
            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                message: 'Pupil not found or is not active'
            });
        }

        // Check that the class exists and is active
        const classResult = await client.query(
            `SELECT id, capacity, is_active
             FROM classes
             WHERE id = $1
             FOR UPDATE`,
            [class_id]
        );

        if (classResult.rows.length === 0 || !classResult.rows[0].is_active) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                message: 'Class not found or is inactive'
            });
        }

        // Check that the term belongs to the selected academic year
        const term = await client.query(
            `SELECT id
             FROM terms
             WHERE id = $1 AND academic_year_id = $2`,
            [term_id, academic_year_id]
        );

        if (term.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                message: 'The selected term does not belong to this academic year'
            });
        }

        // Check class capacity for this term
        const capacity = classResult.rows[0].capacity;

        if (capacity !== null) {
            const count = await client.query(
                `SELECT COUNT(*)::integer AS total
                 FROM enrollments
                 WHERE class_id = $1
                   AND term_id = $2
                   AND status = 'active'`,
                [class_id, term_id]
            );

            if (count.rows[0].total >= capacity) {
                await client.query('ROLLBACK');

                return res.status(400).json({
                    success: false,
                    message: 'This class has reached its capacity'
                });
            }
        }

        // Create the enrollment
        const result = await client.query(
            `INSERT INTO enrollments
                (pupil_id, class_id, academic_year_id, term_id, enrollment_date)
             VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE))
             RETURNING *`,
            [
                pupil_id,
                class_id,
                academic_year_id,
                term_id,
                enrollment_date || null
            ]
        );

        await client.query('COMMIT');
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'PUPIL_ENROLLED',
    entityType: 'enrollment',
    entityId: result.rows[0].id,
    details: {
        pupil_id,
        class_id,
        academic_year_id,
        term_id
    }
});

        return res.status(201).json({
            success: true,
            message: 'Pupil enrolled successfully',
            enrollment: result.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');

        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'This pupil is already enrolled for the selected term'
            });
        }

        console.error('Create enrollment error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to enroll pupil'
        });

    } finally {
        client.release();
    }
};

// Get all enrollments with optional filters
export const getEnrollments = async (req, res) => {
    try {
        const {
            pupil_id,
            class_id,
            academic_year_id,
            term_id,
            status
        } = req.query;

        const result = await pool.query(
            `SELECT
                e.*,
                p.admission_number,
                p.first_name,
                p.last_name,
                c.class_name,
                ay.year_name,
                t.term_name
             FROM enrollments e
             JOIN pupils p ON e.pupil_id = p.id
             JOIN classes c ON e.class_id = c.id
             JOIN academic_years ay ON e.academic_year_id = ay.id
             JOIN terms t ON e.term_id = t.id
             WHERE ($1::bigint IS NULL OR e.pupil_id = $1)
               AND ($2::bigint IS NULL OR e.class_id = $2)
               AND ($3::bigint IS NULL OR e.academic_year_id = $3)
               AND ($4::bigint IS NULL OR e.term_id = $4)
               AND ($5::varchar IS NULL OR e.status = $5)
             ORDER BY e.enrollment_date DESC`,
            [
                pupil_id || null,
                class_id || null,
                academic_year_id || null,
                term_id || null,
                status || null
            ]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            enrollments: result.rows
        });

    } catch (error) {
        console.error('Get enrollments error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve enrollments'
        });
    }
};


// Get one enrollment
export const getEnrollmentById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid enrollment ID'
            });
        }

        const result = await pool.query(
            `SELECT
                e.*,
                p.admission_number,
                p.first_name,
                p.middle_name,
                p.last_name,
                c.class_name,
                ay.year_name,
                t.term_name
             FROM enrollments e
             JOIN pupils p ON e.pupil_id = p.id
             JOIN classes c ON e.class_id = c.id
             JOIN academic_years ay ON e.academic_year_id = ay.id
             JOIN terms t ON e.term_id = t.id
             WHERE e.id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Enrollment not found'
            });
        }

        return res.status(200).json({
            success: true,
            enrollment: result.rows[0]
        });

    } catch (error) {
        console.error('Get enrollment error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve enrollment'
        });
    }
};


// Update enrollment status
export const updateEnrollmentStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid enrollment ID'
            });
        }

        const allowedStatuses = ['active', 'completed', 'cancelled'];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Status must be active, completed or cancelled'
            });
        }

        const result = await pool.query(
            `UPDATE enrollments
             SET status = $1
             WHERE id = $2
             RETURNING *`,
            [status, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Enrollment not found'
            });
        }
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'ENROLLMENT_STATUS_UPDATED',
    entityType: 'enrollment',
    entityId: result.rows[0].id,
    details: {
        new_status: result.rows[0].status
    }
});

        return res.status(200).json({
            success: true,
            message: 'Enrollment status updated successfully',
            enrollment: result.rows[0]
        });

    } catch (error) {
        console.error('Update enrollment status error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update enrollment status'
        });
    }
};


// Get a pupil's enrollment history
export const getPupilEnrollmentHistory = async (req, res) => {
    try {
        const { pupilId } = req.params;

        if (!/^\d+$/.test(pupilId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pupil ID'
            });
        }

        const result = await pool.query(
            `SELECT
                e.*,
                c.class_name,
                ay.year_name,
                t.term_name
             FROM enrollments e
             JOIN classes c ON e.class_id = c.id
             JOIN academic_years ay ON e.academic_year_id = ay.id
             JOIN terms t ON e.term_id = t.id
             WHERE e.pupil_id = $1
             ORDER BY ay.start_date DESC, t.start_date DESC`,
            [pupilId]
        );

        return res.status(200).json({
            success: true,
            pupil_id: pupilId,
            count: result.rows.length,
            history: result.rows
        });

    } catch (error) {
        console.error('Enrollment history error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve pupil enrollment history'
        });
    }
};
