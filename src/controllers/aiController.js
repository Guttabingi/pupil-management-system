
import pool from '../config/db.js';
import { askGroq } from '../integrations/groqService.js';

export const askAssistant = async (req, res) => {
    const { question } = req.body;

    if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a question.'
        });
    }

    if (question.length > 2000) {
        return res.status(400).json({
            success: false,
            message: 'Question must not exceed 2000 characters.'
        });
    }

    try {
        const result = await askGroq(question.trim());

        await pool.query(
            `INSERT INTO ai_assistant_logs
                (staff_user_id, question, response, model_name, status)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                req.staff.id,
                question.trim(),
                result.answer,
                result.model,
                'success'
            ]
        );

        return res.status(200).json({
            success: true,
            answer: result.answer,
            model: result.model
        });

    } catch (error) {
        console.error('AI assistant error:', error.message);

        try {
            await pool.query(
                `INSERT INTO ai_assistant_logs
                    (staff_user_id, question, response, model_name, status)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    req.staff.id,
                    question.trim(),
                    null,
                    process.env.GROQ_MODEL || null,
                    'failed'
                ]
            );
        } catch (logError) {
            console.error('AI logging error:', logError.message);
        }

        return res.status(502).json({
            success: false,
            message: 'AI assistant is temporarily unavailable. Please try again later.'
        });
    }
};
