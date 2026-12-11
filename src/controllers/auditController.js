
import pool from '../config/db.js';

// Retrieve audit logs with optional filters
export const getAuditLogs = async (req, res) => {
    try {
        const {
            action,
            entity_type,
            staff_user_id,
            from,
            to,
            limit = 50,
            offset = 0
        } = req.query;

        const parsedLimit = Number(limit);
        const parsedOffset = Number(offset);

        if (
            !Number.isInteger(parsedLimit) ||
            parsedLimit < 1 ||
            parsedLimit > 100 ||
            !Number.isInteger(parsedOffset) ||
            parsedOffset < 0
        ) {
            return res.status(400).json({
                message: 'Limit must be 1–100 and offset must be zero or greater.'
            });
        }

        const conditions = [];
        const values = [];

        const addFilter = (column, value) => {
            if (value !== undefined && value !== '') {
                values.push(value);
                conditions.push(`${column} = $${values.length}`);
            }
        };

        addFilter('al.action', action);
        addFilter('al.entity_type', entity_type);
        addFilter('al.staff_user_id', staff_user_id);

        if (from) {
            values.push(from);
            conditions.push(`al.created_at >= $${values.length}::timestamptz`);
        }

        if (to) {
            values.push(to);
            conditions.push(`al.created_at <= $${values.length}::timestamptz`);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        values.push(parsedLimit);
        const limitPosition = values.length;

        values.push(parsedOffset);
        const offsetPosition = values.length;

        const result = await pool.query(
            `SELECT
                al.id,
                al.staff_user_id,
                su.full_name AS staff_name,
                al.action,
                al.entity_type,
                al.entity_id,
                al.details,
                al.created_at
             FROM audit_logs al
             LEFT JOIN staff_users su ON su.id = al.staff_user_id
             ${whereClause}
             ORDER BY al.created_at DESC
             LIMIT $${limitPosition}
             OFFSET $${offsetPosition}`,
            values
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            logs: result.rows
        });

    } catch (error) {
        console.error('Get audit logs error:', error);

        return res.status(500).json({
            message: 'Failed to retrieve audit logs.'
        });
    }
};
