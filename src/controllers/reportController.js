
import pool from '../config/db.js';

// Outstanding fee balances by pupil
export const getOutstandingBalances = async (req, res) => {
    try {
        const {
            pupil_id,
            class_id,
            term_id,
            academic_year_id
        } = req.query;

        const result = await pool.query(
            `SELECT
                p.id AS pupil_id,
                p.admission_number,
                p.first_name,
                p.last_name,
                c.class_name,
                ay.year_name,
                t.term_name,
                SUM(fc.amount_charged) AS total_charged,
                SUM(COALESCE(pa.amount_paid, 0)) AS amount_paid,
                SUM(fc.amount_charged - COALESCE(pa.amount_paid, 0))
                    AS outstanding_balance
             FROM pupil_fee_charges fc
             JOIN pupils p ON p.id = fc.pupil_id
             JOIN fee_structures fs ON fs.id = fc.fee_structure_id
             JOIN classes c ON c.id = fs.class_id
             JOIN terms t ON t.id = fs.term_id
             JOIN academic_years ay ON ay.id = t.academic_year_id
             LEFT JOIN (
                 SELECT
                     fee_charge_id,
                     SUM(amount_allocated) AS amount_paid
                 FROM payment_allocations
                 GROUP BY fee_charge_id
             ) pa ON pa.fee_charge_id = fc.id
             WHERE ($1::bigint IS NULL OR p.id = $1)
               AND ($2::bigint IS NULL OR c.id = $2)
               AND ($3::bigint IS NULL OR t.id = $3)
               AND ($4::bigint IS NULL OR ay.id = $4)
             GROUP BY
                p.id, p.admission_number, p.first_name, p.last_name,
                c.class_name, ay.year_name, t.term_name
             HAVING SUM(fc.amount_charged - COALESCE(pa.amount_paid, 0)) > 0
             ORDER BY p.admission_number`,
            [
                pupil_id || null,
                class_id || null,
                term_id || null,
                academic_year_id || null
            ]
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            balances: result.rows
        });

    } catch (error) {
        console.error('Outstanding balances report error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to generate outstanding balances report'
        });
    }
};


// Payments received within a date range
export const getPaymentReport = async (req, res) => {
    try {
        const {
            from,
            to,
            payment_method,
            pupil_id
        } = req.query;

        const result = await pool.query(
            `SELECT
                pay.id,
                pay.receipt_number,
                pay.amount_received,
                pay.payment_method,
                pay.payment_date,
                pay.reference_number,
                pay.notes,
                p.id AS pupil_id,
                p.admission_number,
                p.first_name,
                p.last_name,
                s.full_name AS recorded_by
             FROM payments pay
             JOIN pupils p ON p.id = pay.pupil_id
             JOIN staff_users s ON s.id = pay.recorded_by
             WHERE ($1::date IS NULL OR pay.payment_date::date >= $1)
               AND ($2::date IS NULL OR pay.payment_date::date <= $2)
               AND ($3::varchar IS NULL OR pay.payment_method = $3)
               AND ($4::bigint IS NULL OR pay.pupil_id = $4)
             ORDER BY pay.payment_date DESC`,
            [
                from || null,
                to || null,
                payment_method || null,
                pupil_id || null
            ]
        );

        const totalReceived = result.rows.reduce(
            (total, payment) => total + Number(payment.amount_received),
            0
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            total_received: totalReceived,
            currency: 'UGX',
            payments: result.rows
        });

    } catch (error) {
        console.error('Payment report error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to generate payment report'
        });
    }
};


// Overall financial summary
export const getFinancialSummary = async (req, res) => {
    try {
        const {
            class_id,
            term_id,
            academic_year_id
        } = req.query;

        const result = await pool.query(
            `WITH selected_charges AS (
                SELECT
                    fc.id,
                    fc.amount_charged
                FROM pupil_fee_charges fc
                JOIN fee_structures fs ON fs.id = fc.fee_structure_id
                JOIN terms t ON t.id = fs.term_id
                WHERE ($1::bigint IS NULL OR fs.class_id = $1)
                  AND ($2::bigint IS NULL OR t.id = $2)
                  AND ($3::bigint IS NULL OR t.academic_year_id = $3)
             ),
             charge_totals AS (
                SELECT
                    COUNT(*) AS total_charges,
                    COALESCE(SUM(amount_charged), 0) AS total_charged
                FROM selected_charges
             ),
             allocation_totals AS (
                SELECT
                    COALESCE(SUM(pa.amount_allocated), 0) AS total_allocated
                FROM payment_allocations pa
                JOIN selected_charges sc ON sc.id = pa.fee_charge_id
             )
             SELECT
                ct.total_charges,
                ct.total_charged,
                at.total_allocated,
                ct.total_charged - at.total_allocated AS total_outstanding
             FROM charge_totals ct
             CROSS JOIN allocation_totals at`,
            [
                class_id || null,
                term_id || null,
                academic_year_id || null
            ]
        );

        return res.status(200).json({
            success: true,
            currency: 'UGX',
            summary: result.rows[0]
        });

    } catch (error) {
        console.error('Financial summary error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to generate financial summary'
        });
    }
};
