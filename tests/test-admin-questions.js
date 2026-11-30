
import "dotenv/config";
import pool from "../db.js";
import assert from "node:assert/strict";
const url = `http://localhost:${process.env.PORT || 3000}`;

let adminId;
let userId;
let questionId;

async function createAccount(username) {
    const response = await fetch(url + "/api/register", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            username: username,
            email: username + "@example.invalid",
            password: "TestPassword123"
        })
    });
    assert.equal(response.status, 201);
    const data = await response.json();
    return {
        id: data.user.id,
        cookie: response.headers.get("set-cookie").split(";")[0]
    };
}
async function request(method, path, cookie, body) {
    const headers = {
        "Content-Type": "application/json"
    };
    if (cookie) {
        headers.Cookie = cookie;
    }
    return fetch(url + path, {
        method: method,
        headers: headers,
        body: body ? JSON.stringify(body) : undefined
    });
}

async function testAdminQuestions() {
    try {
        const admin = await createAccount("admin_" + Date.now());
        adminId = admin.id;
        await pool.query(
            "UPDATE users SET role = 'admin' WHERE id = $1",
            [adminId]
        );

        const user = await createAccount("user_" + Date.now());
        userId = user.id;

        const question = {
            question_text: "T18 test question",
            answer_text: "Test answer",
            explanation: "Test explanation",
            difficulty: "easy",
            question_type: "SHORT_ANSWER"
        };
        let response = await request(
            "POST", "/api/questions", null, question
        );
        assert.equal(response.status, 401);
        console.log("PASS: Login is required");

        response = await request(
            "POST", "/api/questions", user.cookie, question
        );
        assert.equal(response.status, 403);
        console.log("PASS: Regular user cannot create questions");
        response = await request(
            "POST", "/api/questions", admin.cookie, question
        );
        assert.equal(response.status, 201);

        const created = await response.json();
        questionId = created.question.id;

        console.log("PASS: Admin can create questions");
        response = await request(
            "POST", "/api/questions", admin.cookie, {}
        );

        assert.equal(response.status, 400);
        console.log("PASS: Missing fields are rejected");
        response = await request(
            "POST", "/api/questions", admin.cookie,
            { ...question, difficulty: "invalid" }
        );
        assert.equal(response.status, 400);
        console.log("PASS: Invalid difficulty is rejected");

        response = await request(
            "POST", "/api/questions", admin.cookie,
            { ...question, question_type: "INVALID" }
        );
        assert.equal(response.status, 400);
        console.log("PASS: Invalid question type is rejected");
        const updatedQuestion = {
            ...question,
            question_text: "T18 updated question",
            difficulty: "medium"
        };

        response = await request(
            "PUT",
            `/api/questions/${questionId}`,
            admin.cookie,
            updatedQuestion
        );
        assert.equal(response.status, 200);
        const updated = await response.json();

        assert.equal(
            updated.question.question_text,
            "T18 updated question"
        );
        assert.equal(updated.question.difficulty, "medium");
        console.log("PASS: Admin can update questions");

        response = await request(
            "PUT",
            `/api/questions/${questionId}`,
            user.cookie,
            updatedQuestion
        );
        assert.equal(response.status, 403);
        console.log("PASS: Regular user cannot update questions");
        const tags = await pool.query(
            "SELECT id FROM tags LIMIT 1"
        );
        assert.ok(tags.rows.length > 0);
        response = await request(
            "POST",
            `/api/questions/${questionId}/tags`,
            admin.cookie,
            { tagId: tags.rows[0].id }
        );
        assert.equal(response.status, 201);
        console.log("PASS: Admin can assign tags");
        response = await request(
            "DELETE",
            `/api/questions/${questionId}`,
            user.cookie
        );
        assert.equal(response.status, 403);
        console.log("PASS: Regular user cannot delete questions");
        response = await request(
            "DELETE",
            `/api/questions/${questionId}`,
            admin.cookie
        );
        assert.equal(response.status, 200);

        const result = await pool.query(
            "SELECT id FROM questions WHERE id = $1",
            [questionId]
        );
        assert.equal(result.rowCount, 0);
        console.log("PASS: Admin can delete questions");

        response = await request(
            "DELETE",
            `/api/questions/${questionId}`,
            admin.cookie
        );
        assert.equal(response.status, 404);
        console.log("PASS: Missing question returns 404");
        console.log("\nAll admin question tests passed!");

    } catch (error) {
        console.error("FAIL:", error.message);
        process.exitCode = 1;

    } finally {
        if (questionId) {
            await pool.query(
                "DELETE FROM question_tags WHERE question_id = $1",
                [questionId]
            );
            await pool.query(
                "DELETE FROM questions WHERE id = $1",
                [questionId]
            );
        }
        if (adminId) {
            await pool.query(
                "DELETE FROM users WHERE id = $1",
                [adminId]
            );
        }
        if (userId) {
            await pool.query(
                "DELETE FROM users WHERE id = $1",
                [userId]
            );
        }
        await pool.end();
    }
}
await testAdminQuestions();
