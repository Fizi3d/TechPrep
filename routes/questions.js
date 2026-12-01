import { Router } from "express";
import pool from "../db.js";

import requireAuth, { requireAdmin } from "../middleware/requireAuth.js";

const questionsRouter = Router();

const DIFFICULTIES = ["intro", "easy", "medium", "hard", "expert"];

const QUESTION_TYPES = [
    "MCQ_SINGLE",
    "MCQ_MULTI",
    "SHORT_ANSWER",
    "FLASHCARD",
    "TRUE_FALSE",
    "FIND_THE_BUG",
    "CODE_OUTPUT"
];

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

// Query params can arrive as arrays (?tag=a&tag=b), so flatten everything to one trimmed string
function readParam(value) {
    if (value === undefined) {
        return "";
    }

    return (Array.isArray(value) ? value.join(",") : String(value)).trim();
}

function readPositiveInt(value, name) {
    if (value === "") {
        return { value: null };
    }

    if (!/^\d+$/.test(value) || Number(value) < 1) {
        return {
            error: `${name} must be a positive whole number`
        };
    }

    return { value: Number(value) };
}

// Turn req.query into clean filters, or return { error } for bad input
export function parseQuestionFilters(query) {
    const type = readParam(query.type).toUpperCase();
    const difficulty = readParam(query.difficulty).toLowerCase();
    const search = readParam(query.search);

    const tags = [...new Set(
        readParam(query.tag)
            .split(",")
            .map((tag) => tag.trim().toLowerCase())
            .filter(Boolean)
    )];

    if (difficulty && !DIFFICULTIES.includes(difficulty)) {
        return {
            error: `difficulty must be one of: ${DIFFICULTIES.join(", ")}`
        };
    }

    const page = readPositiveInt(readParam(query.page), "page");

    if (page.error) {
        return { error: page.error };
    }

    const limit = readPositiveInt(readParam(query.limit), "limit");

    if (limit.error) {
        return { error: limit.error };
    }

    return {
        filters: {
            type,
            difficulty,
            search,
            tags,
            page: page.value || 1,
            limit: Math.min(limit.value || DEFAULT_LIMIT, MAX_LIMIT)
        }
    };
}

// Run the filtered, paginated query. Every filter given is combined with AND.
export async function findQuestions({ type, difficulty, search, tags, page, limit }) {
    const conditions = [];
    const params = [];

    if (type) {
        params.push(type);
        conditions.push(`q.question_type = $${params.length}`);
    }

    if (difficulty) {
        params.push(difficulty);
        conditions.push(`q.difficulty = $${params.length}`);
    }

    if (search) {
        const escaped = search.replace(/[\\%_]/g, (char) => "\\" + char);

        params.push(`%${escaped}%`);

        conditions.push(
            `q.question_text ILIKE $${params.length}`
        );
    }

    if (tags.length > 0) {
        params.push(tags);

        const tagsParam = params.length;

        params.push(tags.length);

        conditions.push(`q.id IN (
            SELECT qt.question_id
            FROM question_tags qt
            JOIN tags t ON t.id = qt.tag_id
            WHERE LOWER(t.name) = ANY($${tagsParam})
            GROUP BY qt.question_id
            HAVING COUNT(DISTINCT LOWER(t.name)) = $${params.length}
        )`);
    }

    const where = conditions.length > 0
        ? `WHERE ${conditions.join(" AND ")}`
        : "";

    const countResult = await pool.query(
        `SELECT COUNT(*) AS total FROM questions q ${where}`,
        params
    );

    const total = Number(countResult.rows[0].total);

    const offset = (page - 1) * limit;

    const result = await pool.query(
        `SELECT
            q.id,
            q.question_text,
            q.difficulty,
            q.question_type,
            q.source_name,
            q.source_url,
            COALESCE((
                SELECT ARRAY_AGG(t.name ORDER BY t.name)
                FROM question_tags qt
                JOIN tags t ON t.id = qt.tag_id
                WHERE qt.question_id = q.id
            ), '{}') AS tags
        FROM questions q
        ${where}
        ORDER BY q.id
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
    );

    return {
        questions: result.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
    };
}

// GET /api/questions?type=&difficulty=&tag=&search=&page=&limit=
questionsRouter.get("/", requireAuth, async (req, res) => {
    const { filters, error } = parseQuestionFilters(req.query);

    if (error) {
        return res.status(400).json({ error });
    }

    try {
        res.json(await findQuestions(filters));

    } catch (error) {
        console.error("Error loading questions:", error);

        res.status(500).json({
            error: "Could not load questions"
        });
    }
});

// POST /api/questions/:questionId/tags
// Example body: { "tagId": 1 }
questionsRouter.post("/:questionId/tags", requireAuth, requireAdmin, async (req, res) => {
    const questionId = Number(req.params.questionId);
    const tagId = Number(req.body?.tagId);

    if (
        !Number.isInteger(questionId) || questionId < 1 ||
        !Number.isInteger(tagId) || tagId < 1
    ) {
        return res.status(400).json({
            error: "questionId and tagId must be positive whole numbers"
        });
    }

    try {
        const question = await pool.query(
            "SELECT id FROM questions WHERE id = $1",
            [questionId]
        );

        if (question.rowCount === 0) {
            return res.status(404).json({
                error: "Question not found"
            });
        }

        const tag = await pool.query(
            "SELECT id, name FROM tags WHERE id = $1",
            [tagId]
        );

        if (tag.rowCount === 0) {
            return res.status(404).json({
                error: "Tag not found"
            });
        }

        const result = await pool.query(
            `INSERT INTO question_tags (question_id, tag_id)
             VALUES ($1, $2)
             ON CONFLICT (question_id, tag_id) DO NOTHING
             RETURNING question_id, tag_id`,
            [questionId, tagId]
        );

        return res.status(result.rowCount ? 201 : 200).json({
            message: result.rowCount
                ? "Tag added to question"
                : "Tag is already assigned to this question",
            questionId,
            tag: tag.rows[0]
        });

    } catch (error) {
        console.error("Error adding tag to question:", error);

        return res.status(500).json({
            error: "Could not add tag to question"
        });
    }
});

questionsRouter.delete(
    "/:questionId/tags/:tagId",
    requireAuth,
    requireAdmin,
    async (req, res) => {
        const questionId = Number(req.params.questionId);
        const tagId = Number(req.params.tagId);

        if (
            !Number.isInteger(questionId) || questionId < 1 ||
            !Number.isInteger(tagId) || tagId < 1
        ) {
            return res.status(400).json({
                error: "questionId and tagId must be positive whole numbers"
            });
        }

        try {
            const result = await pool.query(
                `DELETE FROM question_tags
                 WHERE question_id = $1 AND tag_id = $2
                 RETURNING question_id, tag_id`,
                [questionId, tagId]
            );

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: "That tag is not assigned to this question"
                });
            }

            return res.json({
                message: "Tag removed from question",
                ...result.rows[0]
            });

        } catch (error) {
            console.error("Error removing tag from question:", error);

            return res.status(500).json({
                error: "Could not remove tag from question"
            });
        }
    }
);

questionsRouter.post("/", requireAuth, requireAdmin, async (req, res) => {
    const {
        question_text,
        answer_text,
        answer_data,
        explanation,
        difficulty,
        question_type
    } = req.body || {};

    if (
        typeof question_text !== "string" ||
        !question_text.trim() ||
        !difficulty ||
        !question_type
    ) {
        return res.status(400).json({
            error: "Question, difficulty and type are required"
        });
    }

    if (
        answer_text != null &&
        typeof answer_text !== "string"
    ) {
        return res.status(400).json({
            error: "Invalid answer text"
        });
    }

    if (
        answer_data != null &&
        (typeof answer_data !== "object" || Array.isArray(answer_data))
    ) {
        return res.status(400).json({
            error: "Invalid answer data"
        });
    }

    if (!answer_text?.trim() && !answer_data) {
        return res.status(400).json({
            error: "An answer is required"
        });
    }

    if (!DIFFICULTIES.includes(difficulty)) {
        return res.status(400).json({
            error: "Invalid difficulty"
        });
    }

    if (!QUESTION_TYPES.includes(question_type)) {
        return res.status(400).json({
            error: "Invalid question type"
        });
    }

    if (explanation != null && typeof explanation !== "string") {
        return res.status(400).json({
            error: "Invalid explanation"
        });
    }

    try {
        const result = await pool.query(
            `INSERT INTO questions (
                question_text,
                answer_text,
                answer_data,
                explanation,
                difficulty,
                question_type
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *`,
            [
                question_text.trim(),
                answer_text || null,
                answer_data ? JSON.stringify(answer_data) : null,
                explanation || null,
                difficulty,
                question_type
            ]
        );

        return res.status(201).json({
            message: "Question created successfully",
            question: result.rows[0]
        });

    } catch (error) {
        console.error("Error creating question:", error);

        return res.status(500).json({
            error: "Could not create question"
        });
    }
});

questionsRouter.put("/:id", requireAuth, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);

    const {
        question_text,
        answer_text,
        answer_data,
        explanation,
        difficulty,
        question_type
    } = req.body || {};

    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        return res.status(400).json({
            error: "Invalid question ID"
        });
    }

    if (
        typeof question_text !== "string" ||
        !question_text.trim() ||
        !difficulty ||
        !question_type
    ) {
        return res.status(400).json({
            error: "Question, difficulty and type are required"
        });
    }

    if (
        answer_text != null &&
        typeof answer_text !== "string"
    ) {
        return res.status(400).json({
            error: "Invalid answer text"
        });
    }

    if (
        answer_data != null &&
        (typeof answer_data !== "object" || Array.isArray(answer_data))
    ) {
        return res.status(400).json({
            error: "Invalid answer data"
        });
    }

    if (!answer_text?.trim() && !answer_data) {
        return res.status(400).json({
            error: "An answer is required"
        });
    }

    if (!DIFFICULTIES.includes(difficulty)) {
        return res.status(400).json({
            error: "Invalid difficulty"
        });
    }

    if (!QUESTION_TYPES.includes(question_type)) {
        return res.status(400).json({
            error: "Invalid question type"
        });
    }

    if (explanation != null && typeof explanation !== "string") {
        return res.status(400).json({
            error: "Invalid explanation"
        });
    }

    try {
        const result = await pool.query(
            `UPDATE questions
             SET question_text = $1,
                 answer_text = $2,
                 answer_data = $3,
                 explanation = $4,
                 difficulty = $5,
                 question_type = $6
             WHERE id = $7
             RETURNING *`,
            [
                question_text.trim(),
                answer_text || null,
                answer_data ? JSON.stringify(answer_data) : null,
                explanation || null,
                difficulty,
                question_type,
                id
            ]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Question not found"
            });
        }

        return res.json({
            message: "Question updated successfully",
            question: result.rows[0]
        });

    } catch (error) {
        console.error("Error updating question:", error);

        return res.status(500).json({
            error: "Could not update question"
        });
    }
});

questionsRouter.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        return res.status(400).json({
            error: "Invalid question ID"
        });
    }

    try {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            await client.query(
                "DELETE FROM question_tags WHERE question_id = $1",
                [id]
            );

            const result = await client.query(
                "DELETE FROM questions WHERE id = $1 RETURNING id",
                [id]
            );

            if (result.rowCount === 0) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    error: "Question not found"
                });
            }

            await client.query("COMMIT");

            return res.json({
                message: "Question deleted successfully"
            });

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;

        } finally {
            client.release();
        }

    } catch (error) {
        console.error("Error deleting question:", error);

        return res.status(500).json({
            error: "Could not delete question"
        });
    }
});

questionsRouter.get("/:id", requireAuth, async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        return res.status(400).json({
            error: "Invalid question ID"
        });
    }

    try {
        const result = await pool.query(
            "SELECT * FROM questions WHERE id = $1",
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Question not found"
            });
        }

        const tags = await pool.query(
            `SELECT t.id, t.name
             FROM tags t
             JOIN question_tags qt ON t.id = qt.tag_id
             WHERE qt.question_id = $1
             ORDER BY t.name`,
            [id]
        );

        return res.json({
            question: result.rows[0],
            tags: tags.rows
        });

    } catch (error) {
        console.error("Error loading question:", error);

        return res.status(500).json({
            error: "Could not load question"
        });
    }
});

export default questionsRouter;
