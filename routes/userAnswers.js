
import { Router } from "express";
import pool from "../db.js";
import requireAuth from "../middleware/requireAuth.js";

const userAnswersRouter = Router();

userAnswersRouter.get("/:questionId/answer", requireAuth, async (req, res) => {
    const questionId = Number(req.params.questionId);
    const userId = req.user.id;

    if (!Number.isInteger(questionId) || questionId < 1 || questionId > 2147483647) {
        return res.status(400).json({ error: "Invalid question ID" });
    }

    try {
        const question = await pool.query(
            "SELECT id FROM questions WHERE id = $1",
            [questionId]
        );

        if (question.rowCount === 0) {
            return res.status(404).json({ error: "Question not found" });
        }

        const result = await pool.query(
            `SELECT * FROM user_answers
             WHERE user_id = $1 AND question_id = $2`,
            [userId, questionId]
        );

        return res.json({
            answer: result.rows[0] || null
        });

    } catch (error) {
        console.error("Error loading answer:", error);
        return res.status(500).json({ error: "Could not load answer" });
    }
});

userAnswersRouter.put("/:questionId/answer", requireAuth, async (req, res) => {
    const questionId = Number(req.params.questionId);
    const userId = req.user.id;
    const answerText = req.body?.answer_text;

    if (!Number.isInteger(questionId) || questionId < 1 || questionId > 2147483647) {
        return res.status(400).json({ error: "Invalid question ID" });
    }

    if (typeof answerText !== "string" || !answerText.trim()) {
        return res.status(400).json({ error: "Answer is required" });
    }

    if (answerText.length > 10000) {
        return res.status(400).json({ error: "Answer is too long" });
    }

    try {
        const question = await pool.query(
            "SELECT id FROM questions WHERE id = $1",
            [questionId]
        );

        if (question.rowCount === 0) {
            return res.status(404).json({ error: "Question not found" });
        }

        const result = await pool.query(
            `INSERT INTO user_answers (user_id, question_id, answer_text)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id, question_id)
             DO UPDATE SET
                 answer_text = EXCLUDED.answer_text,
                 updated_at = CURRENT_TIMESTAMP
             RETURNING *`,
            [userId, questionId, answerText.trim()]
        );

        return res.json({
            message: "Answer saved successfully",
            answer: result.rows[0]
        });

    } catch (error) {
        console.error("Error saving answer:", error);
        return res.status(500).json({ error: "Could not save answer" });
    }
});

export default userAnswersRouter;
