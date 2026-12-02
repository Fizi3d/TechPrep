
import dotenv from "dotenv";
import assert from "node:assert/strict";
import pool from "../db.js";

dotenv.config();

const url = `http://localhost:${process.env.PORT || 3000}`;
const stamp = Date.now();

const email1 = `practice1${stamp}@example.com`;
const email2 = `practice2${stamp}@example.com`;

async function request(path, method = "GET", cookie = "", body) {
    return fetch(url + path, {
        method,
        headers: {
            "Content-Type": "application/json",
            Cookie: cookie
        },
        body: body ? JSON.stringify(body) : undefined
    });
}

async function createUser(username, email) {
    const response = await request("/api/register", "POST", "", {
        username,
        email,
        password: "testpassword123"
    });

    assert.ok(response.ok, "Could not register user");

    const cookie = response.headers.get("set-cookie");

    assert.ok(cookie, "Missing session cookie");

    return cookie.split(";")[0];
}

function check(description, condition) {
    assert.ok(condition, description);
    console.log("PASS: " + description);
}

async function testPracticeAttempts() {
    try {
        const owner = await createUser(
            `practice1${stamp}`,
            email1
        );

        const other = await createUser(
            `practice2${stamp}`,
            email2
        );

        const users = await pool.query(
            "SELECT id FROM users WHERE email = $1",
            [email1]
        );

        const userId = users.rows[0].id;

        const questions = await pool.query(
            "SELECT id FROM questions ORDER BY id LIMIT 1"
        );

        assert.ok(questions.rowCount > 0);

        const questionId = questions.rows[0].id;

        const job = await pool.query(
            `INSERT INTO job_descriptions
            (user_id, title, company, content)
            VALUES ($1, $2, $3, $4)
            RETURNING id`,
            [
                userId,
                "Practice Test Job",
                "Test Company",
                "Software development"
            ]
        );

        const plan = await pool.query(
            `INSERT INTO prep_plans
            (job_id, user_id, size, behavioral_share)
            VALUES ($1, $2, $3, $4)
            RETURNING id`,
            [job.rows[0].id, userId, 1, 0.3]
        );

        const item = await pool.query(
            `INSERT INTO prep_plan_items
            (plan_id, question_id, position, category, score, matched_tags)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id`,
            [
                plan.rows[0].id,
                questionId,
                1,
                "technical",
                1,
                ["JavaScript"]
            ]
        );

        const itemId = item.rows[0].id;
        const path = `/api/plan-items/${itemId}/attempts`;

        let response = await request(path);

        check(
            "Login is required",
            response.status === 401
        );

        response = await request(path, "GET", owner);
        let data = await response.json();

        check(
            "New question has no previous attempts",
            response.status === 200 &&
            data.attempts.length === 0
        );

        response = await request(path, "POST", owner, {
            answerText: "My first answer",
            status: "in_progress"
        });

        data = await response.json();

        check(
            "User can submit an answer",
            response.status === 201 &&
            data.attempt?.answerText === "My first answer"
        );

        const firstAttemptId = data.attempt.id;

        check(
            "New answer is not assessed yet",
            data.attempt.assessment === null
        );

        response = await request(
            `/api/attempts/${firstAttemptId}`,
            "PUT",
            owner,
            {
                assessment: "incorrect",
                status: "in_progress"
            }
        );

        data = await response.json();

        check(
            "User can mark an answer incorrect",
            response.status === 200 &&
            data.attempt?.assessment === "incorrect"
        );

        response = await request(path, "POST", owner, {
            answerText: "My improved answer",
            status: "in_progress"
        });

        data = await response.json();

        check(
            "User can retry a question",
            response.status === 201 &&
            data.attempt?.id !== firstAttemptId
        );

        const secondAttemptId = data.attempt.id;

        response = await request(
            `/api/attempts/${secondAttemptId}`,
            "PUT",
            owner,
            {
                assessment: "partial",
                status: "in_progress"
            }
        );

        data = await response.json();

        check(
            "User can mark an answer partially correct",
            response.status === 200 &&
            data.attempt?.assessment === "partial"
        );

        response = await request(
            `/api/attempts/${secondAttemptId}`,
            "PUT",
            owner,
            {
                assessment: "correct",
                status: "solved"
            }
        );

        data = await response.json();

        check(
            "Correct answers can be marked as solved",
            response.status === 200 &&
            data.attempt?.assessment === "correct" &&
            data.attempt?.status === "solved"
        );

        response = await request(path, "GET", owner);
        data = await response.json();

        check(
            "Previous attempts are preserved",
            data.attempts.length === 2
        );

        check(
            "Latest attempt appears first",
            data.attempts[0].id === secondAttemptId
        );

        check(
            "Original incorrect answer is preserved",
            data.attempts[1].answerText === "My first answer" &&
            data.attempts[1].assessment === "incorrect"
        );

        response = await request(path, "GET", other);

        check(
            "Other users cannot view private attempts",
            response.status === 404
        );

        response = await request(path, "POST", other, {
            answerText: "Unauthorized answer"
        });

        check(
            "Other users cannot submit answers to this plan",
            response.status === 404
        );

        response = await request(
            `/api/attempts/${secondAttemptId}`,
            "PUT",
            other,
            {
                assessment: "incorrect"
            }
        );

        check(
            "Other users cannot edit private attempts",
            response.status === 404
        );

        response = await request(path, "POST", owner, {
            answerText: ""
        });

        check(
            "Empty answers are rejected",
            response.status === 400
        );

        response = await request(path, "POST", owner, {
            answerText: "   "
        });

        check(
            "Blank answers are rejected",
            response.status === 400
        );

        response = await request(path, "POST", owner, {
            answerText: 123
        });

        check(
            "Non-text answers are rejected",
            response.status === 400
        );

        response = await request(path, "POST", owner, {
            answerText: "a".repeat(10001)
        });

        check(
            "Very long answers are rejected",
            response.status === 400
        );

        response = await request(
            `/api/attempts/${secondAttemptId}`,
            "PUT",
            owner,
            {
                assessment: "invalid"
            }
        );

        check(
            "Invalid assessments are rejected",
            response.status === 400
        );

        console.log("\nAll practice attempt tests passed!");

    } finally {
        await pool.query(
            "DELETE FROM users WHERE email IN ($1, $2)",
            [email1, email2]
        );

        await pool.end();
    }
}

await testPracticeAttempts();
