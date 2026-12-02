import { Router } from "express";
import pool from "../db.js";

import requireAuth from "../middleware/requireAuth.js";
import { getAttemptFeedback } from "../services/aiFeedback.js";

// Practice attempts on prep plan items (T28). Mounted at /api, so the routes are
//   GET    /api/plan-items/:itemId/attempts   attempts for one plan item, newest first
//   POST   /api/plan-items/:itemId/attempts   record a new attempt
//   PUT    /api/attempts/:attemptId           edit an attempt
//   DELETE /api/attempts/:attemptId           delete an attempt
// Users only ever see or change attempts on their own plans; anything else is 404.
const attemptsRouter = Router();

export const ATTEMPT_STATUSES = ["not_started", "in_progress", "solved"];
export const ASSESSMENTS = ["correct", "partial", "incorrect"];
export const MAX_TEXT_LENGTH = 10000;
const STAR_FIELDS = ["situation", "task", "action", "result"];

const ATTEMPT_COLUMNS = `id, plan_item_id, status, notes,
    star_situation, star_task, star_action, star_result,
    answer_text, assessment, created_at, updated_at`;
function readId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function toAttempt(row) {
    const star = STAR_FIELDS.some((field) => row[`star_${field}`] !== null)
        ? Object.fromEntries(STAR_FIELDS.map((field) => [field, row[`star_${field}`]]))
        : null;

    return {
        id: row.id,
        planItemId: row.plan_item_id,
        status: row.status,
        notes: row.notes,
        star,
        answerText: row.answer_text,
        assessment: row.assessment,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function readText(value, name) {
    if (value === null) {
        return { value: null };
    }
    if (typeof value !== "string") {
        return { error: `${name} must be text` };
    }
    if (value.length > MAX_TEXT_LENGTH) {
        return { error: `${name} must be at most ${MAX_TEXT_LENGTH} characters` };
    }
    // Blank text is stored as null so "cleared" and "never filled in" look the same
    return { value: value.trim() === "" ? null : value };
}

// Turn a request body into column values. Only fields present in the body are returned,
// so the same function works for create (POST) and partial update (PUT).
export function parseAttemptBody(body) {
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
        return { error: "Request body must be a JSON object" };
    }
    const columns = {};

    if (body.answerText !== undefined) {
    const answer = readText(body.answerText, "answerText");

    if (answer.error) {
        return { error: answer.error };
    }

    if (!answer.value) {
        return { error: "Answer cannot be empty" };
    }

    columns.answer_text = answer.value;
}

if (body.assessment !== undefined) {
    if (!ASSESSMENTS.includes(body.assessment)) {
        return { error: "Invalid assessment" };
    }

    columns.assessment = body.assessment;
}

    if (body.status !== undefined) {
        if (!ATTEMPT_STATUSES.includes(body.status)) {
            return { error: `status must be one of: ${ATTEMPT_STATUSES.join(", ")}` };
        }
        columns.status = body.status;
    }

    if (body.notes !== undefined) {
        const notes = readText(body.notes, "notes");
        if (notes.error) {
            return { error: notes.error };
        }
        columns.notes = notes.value;
    }

    if (body.star !== undefined) {
        if (body.star === null) {
            STAR_FIELDS.forEach((field) => { columns[`star_${field}`] = null; });
        } else if (typeof body.star !== "object" || Array.isArray(body.star)) {
            return { error: "star must be an object with situation, task, action and result" };
        } else {
            for (const field of STAR_FIELDS) {
                if (body.star[field] !== undefined) {
                    const text = readText(body.star[field], `star.${field}`);
                    if (text.error) {
                        return { error: text.error };
                    }
                    columns[`star_${field}`] = text.value;
                }
            }
        }
    }

    return { columns };
}

const hasStarValues = (columns) => STAR_FIELDS.some((field) => columns[`star_${field}`]);

// The plan item, but only if it is on one of this user's plans
async function findOwnedItem(itemId, userId) {
    const result = await pool.query(
        `SELECT i.id, i.category
        FROM prep_plan_items i
        JOIN prep_plans p ON p.id = i.plan_id
        WHERE i.id = $1 AND p.user_id = $2`,
        [itemId, userId]
    );
    return result.rows[0] || null;
}

attemptsRouter.get("/plan-items/:itemId/attempts", requireAuth, async (req, res) => {
    const itemId = readId(req.params.itemId);
    if (!itemId) {
        return res.status(400).json({ error: "itemId must be a positive whole number" });
    }

    try {
        if (!(await findOwnedItem(itemId, req.user.id))) {
            return res.status(404).json({ error: "Plan item not found" });
        }
        const result = await pool.query(
            `SELECT ${ATTEMPT_COLUMNS} FROM attempts
            WHERE plan_item_id = $1 AND user_id = $2
            ORDER BY created_at DESC, id DESC`,
            [itemId, req.user.id]
        );
        return res.json({ itemId, attempts: result.rows.map(toAttempt) });
    } catch (error) {
        console.error("Error loading attempts:", error);
        return res.status(500).json({ error: "Could not load attempts" });
    }
});

// Example body: { "status": "in_progress", "notes": "...",
//                 "star": { "situation": "...", "task": "...", "action": "...", "result": "..." } }
attemptsRouter.post("/plan-items/:itemId/attempts", requireAuth, async (req, res) => {
    const itemId = readId(req.params.itemId);
    if (!itemId) {
        return res.status(400).json({ error: "itemId must be a positive whole number" });
    }

    const { columns, error } = parseAttemptBody(req.body ?? {});
    if (error) {
        return res.status(400).json({ error });
    }

    try {
        const item = await findOwnedItem(itemId, req.user.id);
        if (!item) {
            return res.status(404).json({ error: "Plan item not found" });
        }
        if (item.category !== "behavioral" && hasStarValues(columns)) {
            return res.status(400).json({ error: "STAR answers are only for behavioral questions" });
        }

        const names = ["plan_item_id", "user_id", ...Object.keys(columns)];
        const values = [itemId, req.user.id, ...Object.values(columns)];
        const result = await pool.query(
            `INSERT INTO attempts (${names.join(", ")})
            VALUES (${values.map((_, i) => `$${i + 1}`).join(", ")})
            RETURNING ${ATTEMPT_COLUMNS}`,
            values
        );
        return res.status(201).json({ message: "Attempt saved", attempt: toAttempt(result.rows[0]) });
    } catch (error) {
        console.error("Error saving attempt:", error);
        return res.status(500).json({ error: "Could not save attempt" });
    }
});

// Only the fields in the body change. Example body: { "status": "solved" }
attemptsRouter.put("/attempts/:attemptId", requireAuth, async (req, res) => {
    const attemptId = readId(req.params.attemptId);
    if (!attemptId) {
        return res.status(400).json({ error: "attemptId must be a positive whole number" });
    }

    const { columns, error } = parseAttemptBody(req.body ?? {});
    if (error) {
        return res.status(400).json({ error });
    }
    if (Object.keys(columns).length === 0) {
        return res.status(400).json({ error: "Nothing to update: send status, notes or star" });
    }

    try {
        const existing = await pool.query(
            `SELECT i.category FROM attempts a
            JOIN prep_plan_items i ON i.id = a.plan_item_id
            WHERE a.id = $1 AND a.user_id = $2`,
            [attemptId, req.user.id]
        );
        if (existing.rowCount === 0) {
            return res.status(404).json({ error: "Attempt not found" });
        }
        if (existing.rows[0].category !== "behavioral" && hasStarValues(columns)) {
            return res.status(400).json({ error: "STAR answers are only for behavioral questions" });
        }

        const names = Object.keys(columns);
        const values = Object.values(columns);
        const result = await pool.query(
            `UPDATE attempts
            SET ${names.map((name, i) => `${name} = $${i + 1}`).join(", ")},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $${values.length + 1} AND user_id = $${values.length + 2}
            RETURNING ${ATTEMPT_COLUMNS}`,
            [...values, attemptId, req.user.id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Attempt not found" });
        }
        return res.json({ message: "Attempt updated", attempt: toAttempt(result.rows[0]) });
    } catch (error) {
        console.error("Error updating attempt:", error);
        return res.status(500).json({ error: "Could not update attempt" });
    }
});

attemptsRouter.delete("/attempts/:attemptId", requireAuth, async (req, res) => {
    const attemptId = readId(req.params.attemptId);
    if (!attemptId) {
        return res.status(400).json({ error: "attemptId must be a positive whole number" });
    }

    try {
        const result = await pool.query(
            "DELETE FROM attempts WHERE id = $1 AND user_id = $2 RETURNING id",
            [attemptId, req.user.id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Attempt not found" });
        }
        return res.json({ message: "Attempt deleted" });
    } catch (error) {
        console.error("Error deleting attempt:", error);
        return res.status(500).json({ error: "Could not delete attempt" });
    }
});



// AI feedback for an attempt


// Looks up an attempt the user owns, plus the question it's answering
async function findOwnedAttemptWithQuestion(attemptId, userId) {
    const result = await pool.query(
        `SELECT a.id, a.status, a.notes,
            a.star_situation, a.star_task, a.star_action, a.star_result,
            i.category,
            q.question_text, q.answer_text, q.explanation
        FROM attempts a
        JOIN prep_plan_items i ON i.id = a.plan_item_id
        JOIN questions q ON q.id = i.question_id
        WHERE a.id = $1 AND a.user_id = $2`,
        [attemptId, userId]
    );
    return result.rows[0] || null;
}

// POST /api/attempts/:attemptId/feedback
// No body needed — feedback is generated from the attempt's saved notes/STAR answers.
attemptsRouter.post("/attempts/:attemptId/feedback", requireAuth, async (req, res) => {
    const attemptId = readId(req.params.attemptId);
    if (!attemptId) {
        return res.status(400).json({ error: "attemptId must be a positive whole number" });
    }

    try {
        const attempt = await findOwnedAttemptWithQuestion(attemptId, req.user.id);
        if (!attempt) {
            return res.status(404).json({ error: "Attempt not found" });
        }

        const hasAnswer = attempt.category === "behavioral"
            ? [attempt.star_situation, attempt.star_task, attempt.star_action, attempt.star_result].some(Boolean)
            : Boolean(attempt.notes?.trim());

        if (!hasAnswer) {
            return res.status(400).json({
                error: attempt.category === "behavioral"
                    ? "Fill in at least one STAR field before requesting feedback"
                    : "Add notes before requesting feedback"
            });
        }

        const { feedback, score } = await getAttemptFeedback({
            questionText: attempt.question_text,
            answerText: attempt.answer_text,
            explanation: attempt.explanation,
            category: attempt.category,
            notes: attempt.notes,
            star: attempt.category === "behavioral"
                ? {
                    situation: attempt.star_situation,
                    task: attempt.star_task,
                    action: attempt.star_action,
                    result: attempt.star_result
                }
                : null
        });

        const result = await pool.query(
            `UPDATE attempts
            SET ai_feedback = $1, ai_score = $2, ai_feedback_at = CURRENT_TIMESTAMP
            WHERE id = $3 AND user_id = $4
            RETURNING ${ATTEMPT_COLUMNS}, ai_feedback, ai_score, ai_feedback_at`,
            [feedback, score, attemptId, req.user.id]
        );

        return res.json({
            message: "Feedback generated",
            attempt: {
                ...toAttempt(result.rows[0]),
                aiFeedback: result.rows[0].ai_feedback,
                aiScore: result.rows[0].ai_score,
                aiFeedbackAt: result.rows[0].ai_feedback_at
            }
        });
    } catch (error) {
        console.error("Error generating attempt feedback:", error);
        return res.status(502).json({ error: "Could not generate feedback right now" });
    }
});

export default attemptsRouter;
