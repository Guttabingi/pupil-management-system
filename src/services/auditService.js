
import pool from '../config/db.js';

// Record an important action performed in the system
export const recordAuditLog = async ({
    staffUserId,
    action,
    entityType,
    entityId = null,
    details = {}
}) => {
    try {
        await pool.query(
            `INSERT INTO audit_logs
                (staff_user_id, action, entity_type, entity_id, details)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                staffUserId || null,
                action,
                entityType,
                entityId,
                JSON.stringify(details)
            ]
        );
    } catch (error) {
        // Do not hide the original operation's result if audit logging fails.
        console.error('Audit logging failed:', error.message);
    }
};
