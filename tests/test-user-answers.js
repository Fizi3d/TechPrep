
import dotenv from "dotenv";
import assert from "node:assert/strict";
import pool from "../db.js";

dotenv.config();

const url = `http://localhost:${process.env.PORT || 3000}`;
const stamp = Date.now();

const email1 = `answer1${stamp}@example.com`;
const email2 = `answer2${stamp}@example.com`;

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

    assert.ok(response.ok, "Could not register test user");

    const cookie = response.headers.get("set-cookie");

    assert.ok(cookie, "Session cookie is missing");

    return cookie.split(";")[0];
}

function check(description, condition) {
    assert.ok(condition, description);
    console.log("PASS: " + description);
}

async function testUserAnswers() {
    try {
        const owner = await createUser(
            `answer1${stamp}`,
            email1
        );

        const other = await createUser(
            `answer2${stamp}`,
            email2
        );

        const questions = await pool.query(
            "SELECT id FROM questions ORDER BY id LIMIT 1"
        );

        assert.ok(questions.rowCount > 0, "Questions must exist");

        const questionId = questions.rows[0].id;
        const path = `/api/questions/${questionId}/answer`;

        let response = await request(path);

        check(
            "Login is required to retrieve answers",
            response.status === 401
        );

        response = await request(path, "PUT", "", {
            answer_text: "Unauthorized answer"
        });

        check(
            "Login is required to save answers",
            response.status === 401
        );

        response = await request(path, "GET", owner);
        let data = await response.json();

        check(
            "New user has no saved answer",
            response.status === 200 && data.answer === null
        );

        response = await request(path, "PUT", owner, {
            answer_text: "My first answer"
        });

        data = await response.json();

        check(
            "User can save an answer",
            response.status === 200 &&
            data.answer?.answer_text === "My first answer"
        );

        const answerId = data.answer.id;

        response = await request(path, "GET", owner);
        data = await response.json();

        check(
            "User can retrieve a saved answer",
            response.status === 200 &&
            data.answer?.answer_text === "My first answer"
        );

        response = await request(path, "PUT", owner, {
            answer_text: "My updated answer"
        });

        data = await response.json();

        check(
            "User can edit an existing answer",
            response.status === 200 &&
            data.answer?.answer_text === "My updated answer"
        );

        check(
            "Editing does not create a duplicate answer",
            data.answer.id === answerId
        );

        response = await request(path, "GET", other);
        data = await response.json();

        check(
            "Another user cannot see the first user's answer",
            response.status === 200 && data.answer === null
        );

        response = await request(path, "PUT", other, {
            answer_text: "Second user's answer"
        });

        data = await response.json();

        check(
            "Different users can answer the same question",
            response.status === 200 &&
            data.answer?.answer_text === "Second user's answer"
        );

        response = await request(path, "GET", owner);
        data = await response.json();

        check(
            "Other users cannot overwrite saved answers",
            response.status === 200 &&
            data.answer?.answer_text === "My updated answer"
        );

        response = await request(path, "PUT", owner, {
            answer_text: ""
        });

        check(
            "Empty answers are rejected",
            response.status === 400
        );

        response = await request(path, "PUT", owner, {
            answer_text: 123
        });

        check(
            "Non-text answers are rejected",
            response.status === 400
        );

        response = await request(path, "PUT", owner, {
            answer_text: "a".repeat(10001)
        });

        check(
            "Answers exceeding the limit are rejected",
            response.status === 400
        );

        response = await request(
            "/api/questions/-1/answer",
            "GET",
            owner
        );

        check(
            "Invalid question IDs are rejected",
            response.status === 400
        );

        response = await request(
            "/api/questions/2147483647/answer",
            "GET",
            owner
        );

        check(
            "Missing questions return 404",
            response.status === 404
        );

        console.log("\nAll user answer tests passed!");

    } finally {
        await pool.query(
            "DELETE FROM users WHERE email IN ($1, $2)",
            [email1, email2]
        );

        await pool.end();
    }
}

await testUserAnswers();
