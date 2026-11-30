import dotenv from "dotenv";
import assert from "node:assert/strict";
import pool from "../db.js";

dotenv.config();

const url = `http://localhost:${process.env.PORT || 3000}`;
const stamp = Date.now();

const ownerEmail = `jobowner${stamp}@example.com`;
const otherEmail = `jobother${stamp}@example.com`;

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

async function testJobOwnership() {
    try {
        const owner = await createUser(
            `jobowner${stamp}`,
            ownerEmail
        );

        const other = await createUser(
            `jobother${stamp}`,
            otherEmail
        );

        const job = {
            title: "Software Engineer",
            company: "Test Company",
            content: "Experience with JavaScript and SQL.",
            link: "https://example.com/jobs",
            notes: "Prepare for technical interview.",
            status: "preparing"
        };

        // Create a job as the owner.
        const create = await request(
            "/api/jobs", "POST", owner, job
        );

        check("Owner can create a job", create.status === 201);

        const created = await create.json();
        const id = created.job.id;

        check("Job link is saved", created.job.link === job.link);
        check("Job notes are saved", created.job.notes === job.notes);
        check("Job status is saved", created.job.status === "preparing");

        // Owner can update the job.
        const updatedJob = {
            ...job,
            title: "Senior Software Engineer",
            status: "applied"
        };

        const update = await request(
            `/api/jobs/${id}`, "PUT", owner, updatedJob
        );

        check("Owner can update job", update.status === 200);

        const updated = await update.json();

        check(
            "Updated title is correct",
            updated.job.title === updatedJob.title
        );

        check(
            "Updated status is correct",
            updated.job.status === "applied"
        );

        // Validation tests.
        const invalidStatus = await request(
            `/api/jobs/${id}`, "PUT", owner,
            { ...job, status: "invalid" }
        );

        check("Invalid status rejected", invalidStatus.status === 400);

        const invalidLink = await request(
            "/api/jobs", "POST", owner,
            { ...job, link: "not-a-url" }
        );

        check("Invalid URL rejected", invalidLink.status === 400);

        // Another user cannot see the owner's job.
        const list = await request("/api/jobs", "GET", other);
        const listData = await list.json();

        check(
            "Other user cannot see owner's job in list",
            list.status === 200 &&
            !listData.jobs.some((item) => item.id === id)
        );

        const readOther = await request(
            `/api/jobs/${id}`, "GET", other
        );

        check(
            "Other user cannot retrieve job",
            readOther.status === 404
        );

        const updateOther = await request(
            `/api/jobs/${id}`, "PUT", other, job
        );

        check(
            "Other user cannot update job",
            updateOther.status === 404
        );

        const deleteOther = await request(
            `/api/jobs/${id}`, "DELETE", other
        );

        check(
            "Other user cannot delete job",
            deleteOther.status === 404
        );

        // Tag ownership tests.
        const tagsResponse = await request(
            "/api/tags", "GET", owner
        );

        const tagsData = await tagsResponse.json();
        const tagId = tagsData.tags?.[0]?.id;

        assert.ok(tagId, "Database must contain at least one tag");

        const addTag = await request(
            `/api/jobs/${id}/tags`, "POST", owner, { tagId }
        );

        check("Owner can assign tag", addTag.status === 201);

        const readTagsOther = await request(
            `/api/jobs/${id}/tags`, "GET", other
        );

        check(
            "Other user cannot retrieve job tags",
            readTagsOther.status === 404
        );

        const addTagOther = await request(
            `/api/jobs/${id}/tags`, "POST", other, { tagId }
        );

        check(
            "Other user cannot assign tags",
            addTagOther.status === 404
        );

        const removeTagOther = await request(
            `/api/jobs/${id}/tags/${tagId}`, "DELETE", other
        );

        check(
            "Other user cannot remove tags",
            removeTagOther.status === 404
        );

        const getTags = await request(
            `/api/jobs/${id}/tags`, "GET", owner
        );

        const assignedTags = await getTags.json();

        check(
            "Original tag remains assigned",
            assignedTags.tags.some((tag) => tag.id === tagId)
        );

        const removeTag = await request(
            `/api/jobs/${id}/tags/${tagId}`, "DELETE", owner
        );

        check("Owner can remove tag", removeTag.status === 200);

        // Owner can still access and delete the job.
        const finalRead = await request(
            `/api/jobs/${id}`, "GET", owner
        );

        const finalJob = await finalRead.json();

        check(
            "Owner's job was not modified by other user",
            finalRead.status === 200 &&
            finalJob.title === updatedJob.title &&
            finalJob.status === "applied"
        );

        const removeJob = await request(
            `/api/jobs/${id}`, "DELETE", owner
        );

        check("Owner can delete job", removeJob.status === 200);

        console.log("\nAll job ownership tests passed!");

    } finally {
        // Clean up temporary test accounts and their jobs.
        await pool.query(
            "DELETE FROM users WHERE email IN ($1, $2)",
            [ownerEmail, otherEmail]
        );

        await pool.end();
    }
}

await testJobOwnership();
