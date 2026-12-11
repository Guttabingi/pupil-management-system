
import pool from '../config/db.js';
import { randomBytes } from 'node:crypto';
import { recordAuditLog } from '../services/auditService.js';

// Generate a unique receipt number when one is not supplied.
const generateReceiptNumber = () => {
    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const suffix = randomBytes(3).toString('hex').toUpperCase();

    return `PMS-${date}-${suffix}`;
};

// Record a payment made by a pupil.
export const recordPayment = async (req, res) => {
    try {
        const {
            pupil_id,
            amount_received,
            payment_method,
            payment_date,
            reference_number,
            receipt_number,
            notes
        } = req.body;

        if (!pupil_id || !amount_received || !payment_method) {
            return res.status(400).json({
                message: 'Pupil ID, amount received, and payment method are required.'
            });
        }

        const amount = Number(amount_received);

        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                message: 'Amount received must be a number greater than zero.'
            });
        }

        const allowedMethods = ['cash', 'bank', 'mobile_money', 'other'];

        if (!allowedMethods.includes(payment_method)) {
            return res.status(400).json({
                message: 'Invalid payment method. Use cash, bank, mobile_money, or other.'
            });
        }

        const pupilResult = await pool.query(
            'SELECT id FROM pupils WHERE id = $1',
            [pupil_id]
        );

        if (pupilResult.rows.length === 0) {
            return res.status(404).json({
                message: 'Pupil not found.'
            });
        }

        const finalReceiptNumber = receipt_number || generateReceiptNumber();

        const result = await pool.query(
            `INSERT INTO payments (
                pupil_id,
                receipt_number,
                amount_received,
                payment_method,
                payment_date,
                reference_number,
                recorded_by,
                notes
            )
            VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, CURRENT_TIMESTAMP), $6, $7, $8)
            RETURNING *`,
            [
                pupil_id,
                finalReceiptNumber,
                amount,
                payment_method,
                payment_date || null,
                reference_number || null,
                req.staff.id,
                notes || null
            ]
        );
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'PAYMENT_RECORDED',
    entityType: 'payment',
    entityId: result.rows[0].id,
    details: {
        pupil_id,
        amount_received: amount,
        payment_method,
        receipt_number: finalReceiptNumber
    }
});

        return res.status(201).json({
            message: 'Payment recorded successfully.',
            payment: result.rows[0]
        });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'That receipt number already exists. Please use a different one.'
            });
        }

        console.error('Record payment error:', error);

        return res.status(500).json({
            message: 'An error occurred while recording the payment.'
        });
    }
};

// Allocate a recorded payment to one or more pupil fee charges.
export const allocatePayment = async (req, res) => {
    const client = await pool.connect();

    try {
        const paymentId = req.params.id;
        const { allocations } = req.body;

        if (!Array.isArray(allocations) || allocations.length === 0) {
            return res.status(400).json({
                message: 'Provide at least one fee charge allocation.'
            });
        }

        const chargeIds = allocations.map(item => Number(item.fee_charge_id));

        if (
            allocations.some(item =>
                !item.fee_charge_id ||
                !Number.isFinite(Number(item.amount_allocated)) ||
                Number(item.amount_allocated) <= 0
            )
        ) {
            return res.status(400).json({
                message: 'Each allocation must have a valid fee charge ID and an amount greater than zero.'
            });
        }

        if (chargeIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
            return res.status(400).json({
                message: 'Fee charge IDs must be valid positive integers.'
            });
        }

        if (new Set(chargeIds).size !== chargeIds.length) {
            return res.status(400).json({
                message: 'A fee charge cannot appear more than once in the same allocation request.'
            });
        }

        await client.query('BEGIN');

        const paymentResult = await client.query(
            `SELECT *
             FROM payments
             WHERE id = $1
             FOR UPDATE`,
            [paymentId]
        );

        if (paymentResult.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(404).json({
                message: 'Payment not found.'
            });
        }

        const payment = paymentResult.rows[0];

        const existingResult = await client.query(
            `SELECT COALESCE(SUM(amount_allocated), 0) AS total_allocated
             FROM payment_allocations
             WHERE payment_id = $1`,
            [paymentId]
        );

        const alreadyAllocated = Number(existingResult.rows[0].total_allocated);
        const paymentAmount = Number(payment.amount_received);
        const requestedTotal = allocations.reduce(
            (sum, item) => sum + Number(item.amount_allocated),
            0
        );

        if (alreadyAllocated + requestedTotal > paymentAmount + 0.001) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                message: 'The requested allocations exceed the unallocated payment amount.',
                payment_amount: paymentAmount,
                already_allocated: alreadyAllocated,
                available_to_allocate: Number((paymentAmount - alreadyAllocated).toFixed(2)),
                requested_allocation: Number(requestedTotal.toFixed(2))
            });
        }

        const insertedAllocations = [];

        // Lock charges in ascending ID order to reduce transaction deadlocks.
        const sortedAllocations = [...allocations].sort(
            (a, b) => Number(a.fee_charge_id) - Number(b.fee_charge_id)
        );

        for (const item of sortedAllocations) {
            const chargeResult = await client.query(
                `SELECT *
                 FROM pupil_fee_charges
                 WHERE id = $1
                 FOR UPDATE`,
                [item.fee_charge_id]
            );

            if (chargeResult.rows.length === 0) {
                throw new Error(`Fee charge ${item.fee_charge_id} was not found.`);
            }

            const charge = chargeResult.rows[0];

            if (String(charge.pupil_id) !== String(payment.pupil_id)) {
                throw new Error(
                    `Fee charge ${item.fee_charge_id} does not belong to the pupil associated with this payment.`
                );
            }

            const allocatedResult = await client.query(
                `SELECT COALESCE(SUM(amount_allocated), 0) AS total_allocated
                 FROM payment_allocations
                 WHERE fee_charge_id = $1`,
                [item.fee_charge_id]
            );

            const chargeAlreadyPaid = Number(allocatedResult.rows[0].total_allocated);
            const chargeAmount = Number(charge.amount_charged);
            const allocationAmount = Number(item.amount_allocated);
            const remainingBalance = chargeAmount - chargeAlreadyPaid;

            if (allocationAmount > remainingBalance + 0.001) {
                throw new Error(
                    `Allocation for fee charge ${item.fee_charge_id} exceeds its remaining balance of ${remainingBalance.toFixed(2)}.`
                );
            }

            const insertResult = await client.query(
                `INSERT INTO payment_allocations (
                    payment_id,
                    fee_charge_id,
                    amount_allocated
                )
                VALUES ($1, $2, $3)
                RETURNING *`,
                [paymentId, item.fee_charge_id, allocationAmount]
            );

            insertedAllocations.push(insertResult.rows[0]);
        }

        await client.query('COMMIT');
        await recordAuditLog({
    staffUserId: req.staff.id,
    action: 'PAYMENT_ALLOCATED',
    entityType: 'payment',
    entityId: paymentId,
    details: {
        allocations: insertedAllocations
    }
});

        return res.status(201).json({
            message: 'Payment allocated successfully.',
            payment_id: paymentId,
            allocations: insertedAllocations
        });
    } catch (error) {
        await client.query('ROLLBACK');

        if (error.code === '23505') {
            return res.status(409).json({
                message: 'This payment has already been allocated to that fee charge.'
            });
        }

        if (error.message.includes('not found') ||
            error.message.includes('does not belong') ||
            error.message.includes('exceeds its remaining balance')) {
            return res.status(400).json({
                message: error.message
            });
        }

        console.error('Allocate payment error:', error);

        return res.status(500).json({
            message: 'An error occurred while allocating the payment.'
        });
    } finally {
        client.release();
    }
};

// List payments, with optional filters.
export const getPayments = async (req, res) => {
    try {
        const {
            pupil_id,
            payment_method,
            receipt_number,
            from_date,
            to_date
        } = req.query;

        const result = await pool.query(
            `SELECT
                p.*,
                COALESCE(a.total_allocated, 0)::numeric(12,2) AS total_allocated,
                (p.amount_received - COALESCE(a.total_allocated, 0))::numeric(12,2)
                    AS unallocated_amount
             FROM payments p
             LEFT JOIN (
                SELECT payment_id, SUM(amount_allocated) AS total_allocated
                FROM payment_allocations
                GROUP BY payment_id
             ) a ON a.payment_id = p.id
             WHERE ($1::bigint IS NULL OR p.pupil_id = $1)
               AND ($2::varchar IS NULL OR p.payment_method = $2)
               AND ($3::varchar IS NULL OR p.receipt_number ILIKE '%' || $3 || '%')
               AND ($4::date IS NULL OR p.payment_date::date >= $4)
               AND ($5::date IS NULL OR p.payment_date::date <= $5)
             ORDER BY p.payment_date DESC`,
            [
                pupil_id || null,
                payment_method || null,
                receipt_number || null,
                from_date || null,
                to_date || null
            ]
        );

        return res.status(200).json({
            count: result.rows.length,
            payments: result.rows
        });
    } catch (error) {
        console.error('Get payments error:', error);

        return res.status(500).json({
            message: 'An error occurred while retrieving payments.'
        });
    }
};

// Get one payment and its allocations.
export const getPaymentById = async (req, res) => {
    try {
        const paymentResult = await pool.query(
            `SELECT
                p.*,
                COALESCE(SUM(pa.amount_allocated), 0)::numeric(12,2) AS total_allocated,
                (p.amount_received - COALESCE(SUM(pa.amount_allocated), 0))::numeric(12,2)
                    AS unallocated_amount
             FROM payments p
             LEFT JOIN payment_allocations pa ON pa.payment_id = p.id
             WHERE p.id = $1
             GROUP BY p.id`,
            [req.params.id]
        );

        if (paymentResult.rows.length === 0) {
            return res.status(404).json({
                message: 'Payment not found.'
            });
        }

        const allocationsResult = await pool.query(
            `SELECT
                pa.*,
                pfc.pupil_id,
                pfc.amount_charged,
                fs.fee_name
             FROM payment_allocations pa
             JOIN pupil_fee_charges pfc ON pfc.id = pa.fee_charge_id
             JOIN fee_structures fs ON fs.id = pfc.fee_structure_id
             WHERE pa.payment_id = $1
             ORDER BY pa.id`,
            [req.params.id]
        );

        return res.status(200).json({
            payment: paymentResult.rows[0],
            allocations: allocationsResult.rows
        });
    } catch (error) {
        console.error('Get payment details error:', error);

        return res.status(500).json({
            message: 'An error occurred while retrieving payment details.'
        });
    }
};

// Get all payments made by a particular pupil.
export const getPupilPayments = async (req, res) => {
    try {
        const pupilResult = await pool.query(
            'SELECT id FROM pupils WHERE id = $1',
            [req.params.pupilId]
        );

        if (pupilResult.rows.length === 0) {
            return res.status(404).json({
                message: 'Pupil not found.'
            });
        }

        const result = await pool.query(
            `SELECT
                p.*,
                COALESCE(a.total_allocated, 0)::numeric(12,2) AS total_allocated,
                (p.amount_received - COALESCE(a.total_allocated, 0))::numeric(12,2)
                    AS unallocated_amount
             FROM payments p
             LEFT JOIN (
                SELECT payment_id, SUM(amount_allocated) AS total_allocated
                FROM payment_allocations
                GROUP BY payment_id
             ) a ON a.payment_id = p.id
             WHERE p.pupil_id = $1
             ORDER BY p.payment_date DESC`,
            [req.params.pupilId]
        );

        return res.status(200).json({
            pupil_id: req.params.pupilId,
            count: result.rows.length,
            payments: result.rows
        });
    } catch (error) {
        console.error('Get pupil payments error:', error);

        return res.status(500).json({
            message: 'An error occurred while retrieving the pupil payment history.'
        });
    }
};
