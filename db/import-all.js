
import { readFile } from "node:fs/promises";
import pool from "../db.js";

const files = [
    "technical-a.json",
    "technical-b.json",
    "technical-c.json",
    "behavioral-a.json",
    "behavioral-b.json"
];

let added = 0;
let total = 0;

const client = await pool.connect();

try {
    await client.query("BEGIN");

    for (const file of files) {
        const content = await readFile(`./db/data/${file}`, "utf8");
        const data = JSON.parse(content);

        console.log("Importing:", file);
        console.log("Questions found:", data.questions.length);

        total += data.questions.length;

        for (const question of data.questions) {
            const result = await client.query(
                `INSERT INTO questions (
                    question_text,
                    answer_text,
                    answer_data,
                    explanation,
                    difficulty,
                    question_type,
                    source_name,
                    source_url,
                    source_question_id
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                ON CONFLICT (source_name, source_question_id)
                DO NOTHING
                RETURNING id`,
                [
                    question.prompt,
                    question.answer,
                    JSON.stringify({
                        sampleAnswer: question.answer
                    }),
                    question.explanation,
                    question.difficulty,
                    question.type,
                    question.source_name,
                    question.source_url,
                    question.id
                ]
            );

            added += result.rowCount;

            const questionResult = await client.query(
                `SELECT id FROM questions
                 WHERE source_name = $1
                 AND source_question_id = $2`,
                [question.source_name, question.id]
            );

            const questionId = questionResult.rows[0].id;

            for (const tag of question.tags) {
                await client.query(
                    `INSERT INTO tags (name)
                     VALUES ($1)
                     ON CONFLICT (name) DO NOTHING`,
                    [tag]
                );

                const tagResult = await client.query(
                    "SELECT id FROM tags WHERE name = $1",
                    [tag]
                );

                const tagId = tagResult.rows[0].id;

                await client.query(
                    `INSERT INTO question_tags (question_id, tag_id)
                     VALUES ($1, $2)
                     ON CONFLICT DO NOTHING`,
                    [questionId, tagId]
                );
            }
        }
    }

    await client.query("COMMIT");

    console.log("\nImport completed!");
    console.log("Total questions found:", total);
    console.log("New questions added:", added);
    console.log("Existing questions skipped:", total - added);

} catch (error) {
    await client.query("ROLLBACK");
    console.error("Error importing questions:", error.message);
    process.exitCode = 1;
} finally {
    client.release();
    await pool.end();
}
