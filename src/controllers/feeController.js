
import pool from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';

// Create a fee structure
export const createFeeStructure = async (req, res) => {
    try {
        const {
            class_id,
            term_id,
            fee_name,
            amount,
            currency_code,
            description
        } = req.body;

        if (!class_id || !term_id || !fee_name || amount === undefined) {
            return res.status(400).json({
                success: false,
                message: 'Class, term, fee name and amount are required'
            });
        }

        if (
            !/^\d+$/.test(String(class_id)) ||
            !/^\d+$/.test(String(term_id))
        ) {
            return res.status(400).json({
                success: false,
                message: 'Class ID and term ID must be valid integers'
            });
        }

        if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Fee amount must be greater than zero'
            });
        }

        const name = String(fee_name).trim();

        if (!name) {
            return res.status(400).json({
                success: false,
                message: 'Fee name cannot be empty'
            });
        }

        const currency = (currency_code || 'UGX').toUpperCase();

        if (!/^[A-Z]{3}$/.test(currency)) {
            return res.status(400).json({
                success: false,
                message: 'Currency code must contain three letters'
            });
        }

        const classResult = await pool.query(
            'SELECT id, is_active FROM classes WHERE id = $1',
            [class_id]
        );

        if (
            classResult.rows.length === 0 ||
            !classResult.rows[0].is_active
        ) {
            return res.status(400).json({
                success: false,
                message: 'Class not found or inactive'
            });
        }

        const termResult = await pool.query(
            'SELECT id FROM terms WHERE id = $1',
            [term_id]
        );

        if (termResult.rows.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Academic term not found'
            });
        }

        const result = await pool.query(
            `INSERT INTO fee_structures
                (class_id, term_id, fee_name, amount, currency_code, description)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                class_id,
                term_id,
                name,
                amount,
                currency,
                description?.trim() || null
            ]
        );
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'FEE_STRUCTURE_CREATED',
    entityType: 'fee_structure',
    entityId: result.rows[0].id,
    details: {
        fee_name: result.rows[0].fee_name,
        class_id: result.rows[0].class_id,
        term_id: result.rows[0].term_id,
        amount: result.rows[0].amount
    }
});

        return res.status(201).json({
            success: true,
            message: 'Fee structure created successfully',
            fee_structure: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'This fee already exists for the selected class and term'
            });
        }

        console.error('Create fee structure error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to create fee structure'
        });
    }
};


// Get fee structures
export const getFeeStructures = async (req, res) => {
    try {
        const { class_id, term_id } = req.query;

        const result = await pool.query(
            `SELECT
                fs.*,
                c.class_name,
                t.term_name,
                ay.year_name
             FROM fee_structures fs
             JOIN classes c ON fs.class_id = c.id
             JOIN terms t ON fs.term_id = t.id
             JOIN academic_years ay ON t.academic_year_id = ay.id
             WHERE ($1::bigint IS NULL OR fs.class_id = $1)
               AND ($2::bigint IS NULL OR fs.term_id = $2)
             ORDER BY ay.start_date DESC, t.start_date, c.class_name, fs.fee_name`,
            [class_id || null, term_id || null]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            fee_structures: result.rows
        });

    } catch (error) {
        console.error('Get fee structures error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve fee structures'
        });
    }
};


// Update a fee structure
export const updateFeeStructure = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid fee structure ID'
            });
        }

        const allowedFields = [
            'fee_name',
            'amount',
            'currency_code',
            'description'
        ];

        const updates = Object.entries(req.body)
            .filter(([key]) => allowedFields.includes(key));

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid fee fields provided'
            });
        }

        for (const [key, value] of updates) {
            if (key === 'fee_name' && !String(value).trim()) {
                return res.status(400).json({
                    success: false,
                    message: 'Fee name cannot be empty'
                });
            }

            if (
                key === 'amount' &&
                (!Number.isFinite(Number(value)) || Number(value) <= 0)
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Amount must be greater than zero'
                });
            }

            if (
                key === 'currency_code' &&
                !/^[A-Za-z]{3}$/.test(String(value))
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Currency code must contain three letters'
                });
            }
        }

        const values = updates.map(([key, value]) => {
            if (key === 'fee_name') return String(value).trim();
            if (key === 'currency_code') return String(value).toUpperCase();
            if (key === 'description') return value?.trim() || null;
            return value;
        });

        const setClause = updates.map(
            ([key], index) => `${key} = $${index + 1}`
        );

        values.push(id);

        const result = await pool.query(
            `UPDATE fee_structures
             SET ${setClause.join(', ')}
             WHERE id = $${values.length}
             RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Fee structure not found'
            });
        }
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'FEE_STRUCTURE_UPDATED',
    entityType: 'fee_structure',
    entityId: result.rows[0].id,
    details: {
        updated_fields: updates.map(([key]) => key)
    }
});

        return res.status(200).json({
            success: true,
            message: 'Fee structure updated successfully',
            fee_structure: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'A fee with this name already exists for this class and term'
            });
        }

        console.error('Update fee structure error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update fee structure'
        });
    }
};


// Assign a fee structure to an individual pupil
export const assignFeeToPupil = async (req, res) => {
    const client = await pool.connect();

    try {
        const { pupil_id, fee_structure_id, due_date } = req.body;

        if (!pupil_id || !fee_structure_id) {
            return res.status(400).json({
                success: false,
                message: 'Pupil ID and fee structure ID are required'
            });
        }

        if (
            !/^\d+$/.test(String(pupil_id)) ||
            !/^\d+$/.test(String(fee_structure_id))
        ) {
            return res.status(400).json({
                success: false,
                message: 'Pupil ID and fee structure ID must be valid integers'
            });
        }

        if (
            due_date !== undefined &&
            due_date !== null &&
            !/^\d{4}-\d{2}-\d{2}$/.test(due_date)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Due date must use YYYY-MM-DD format'
            });
        }

        await client.query('BEGIN');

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
                message: 'Pupil not found or inactive'
            });
        }

        const fee = await client.query(
            `SELECT id, class_id, term_id, amount
             FROM fee_structures
             WHERE id = $1`,
            [fee_structure_id]
        );

        if (fee.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                success: false,
                message: 'Fee structure not found'
            });
        }

        const structure = fee.rows[0];

        const enrollment = await client.query(
            `SELECT id
             FROM enrollments
             WHERE pupil_id = $1
               AND class_id = $2
               AND term_id = $3
               AND status = 'active'`,
            [pupil_id, structure.class_id, structure.term_id]
        );

        if (enrollment.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                success: false,
                message: 'Pupil is not actively enrolled in this class for the selected term'
            });
        }

        const result = await client.query(
            `INSERT INTO pupil_fee_charges
                (pupil_id, fee_structure_id, amount_charged, due_date)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                pupil_id,
                fee_structure_id,
                structure.amount,
                due_date || null
            ]
        );

        await client.query('COMMIT');
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'FEE_ASSIGNED_TO_PUPIL',
    entityType: 'pupil_fee_charge',
    entityId: result.rows[0].id,
    details: {
        pupil_id,
        fee_structure_id,
        amount_charged: result.rows[0].amount_charged,
        due_date: result.rows[0].due_date
    }
});

        return res.status(201).json({
            success: true,
            message: 'Fee assigned to pupil successfully',
            fee_charge: result.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');

        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'This fee has already been assigned to this pupil'
            });
        }

        console.error('Assign fee error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to assign fee to pupil'
        });

    } finally {
        client.release();
    }
};



// Get a pupil's fee charges and outstanding balances
export const getPupilFeeCharges = async (req, res) => {
    try {
        const { pupilId } = req.params;

        if (!/^\d+$/.test(pupilId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pupil ID'
            });
        }

        const pupil = await pool.query(
            'SELECT id, admission_number, first_name, last_name FROM pupils WHERE id = $1',
            [pupilId]
        );

        if (pupil.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Pupil not found'
            });
        }

        const result = await pool.query(
            `SELECT
                pfc.id AS fee_charge_id,
                pfc.pupil_id,
                pfc.fee_structure_id,
                fs.fee_name,
                fs.currency_code,
                pfc.amount_charged,
                pfc.due_date,
                COALESCE(SUM(pa.amount_allocated), 0)::numeric(12,2) AS amount_paid,
                (pfc.amount_charged - COALESCE(SUM(pa.amount_allocated), 0))::numeric(12,2) AS balance,
                c.class_name,
                t.term_name,
                ay.year_name
             FROM pupil_fee_charges pfc
             JOIN fee_structures fs ON pfc.fee_structure_id = fs.id
             JOIN classes c ON fs.class_id = c.id
             JOIN terms t ON fs.term_id = t.id
             JOIN academic_years ay ON t.academic_year_id = ay.id
             LEFT JOIN payment_allocations pa ON pa.fee_charge_id = pfc.id
             WHERE pfc.pupil_id = $1
             GROUP BY pfc.id, fs.id, c.id, t.id, ay.id
             ORDER BY ay.start_date DESC, t.start_date DESC, fs.fee_name`,
            [pupilId]
        );

        const total = result.rows.reduce(
            (summary, charge) => {
                summary.total_charged += Number(charge.amount_charged);
                summary.total_paid += Number(charge.amount_paid);
                summary.total_balance += Number(charge.balance);
                return summary;
            },
            { total_charged: 0, total_paid: 0, total_balance: 0 }
        );

        return res.status(200).json({
            success: true,
            pupil: pupil.rows[0],
            summary: total,
            charges: result.rows
        });

    } catch (error) {
        console.error('Get pupil fee charges error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve pupil fee charges'
        });
    }
};
