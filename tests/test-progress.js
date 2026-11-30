// Integration tests for the progress API (T30).
// Needs the server running (node server.js) with the questions imported.
import dotenv from "dotenv";
dotenv.config();

const url = `http://localhost:${process.env.PORT || 3000}`;
let failures = 0;

function check(description, condition) {
    if (condition) {
        console.log("PASS: " + description);
    } else {
        console.error("FAIL: " + description);
        failures++;
    }
}

async function loginAs(username) {
    const account = { username, email: `${username}@example.com`, password: "testpassword123" };
    let res = await fetch(url + "/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(account)
    });
    if (!res.ok) {
        res = await fetch(url + "/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: account.email, password: account.password })
        });
    }
    const setCookie = res.headers.get("set-cookie");
    return setCookie ? setCookie.split(";")[0] : "";
}

function api(cookie) {
    return async (method, path, body) => {
        const res = await fetch(url + path, {
            method,
            headers: { "Content-Type": "application/json", Cookie: cookie },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        const data = await res.json().catch(() => null);
        return { status: res.status, data };
    };
}

async function createTaggedJob(call, title, tagNames) {
    const job = (await call("POST", "/api/jobs", { title, content: title })).data.job;
    const tags = (await call("GET", "/api/tags")).data.tags;
    for (const name of tagNames) {
        await call("POST", `/api/jobs/${job.id}/tags`, { tagId: tags.find((tag) => tag.name === name).id });
    }
    return job.id;
}

// Recompute progress for a plan straight from each item's raw attempts:
// the latest saved attempt (by updatedAt, then id) decides the item's status.
async function expectedFromRawAttempts(call, plan) {
    const counts = () => ({ total: 0, solved: 0, inProgress: 0, notStarted: 0 });
    const expected = { ...counts(), byCategory: { technical: counts(), behavioral: counts() } };
    for (const item of plan.items) {
        const attempts = (await call("GET", `/api/plan-items/${item.id}/attempts`)).data.attempts;
        const latest = [...attempts].sort((a, b) =>
            new Date(b.updatedAt) - new Date(a.updatedAt) || b.id - a.id)[0];
        const status = latest?.status ?? "not_started";
        const key = { solved: "solved", in_progress: "inProgress", not_started: "notStarted" }[status];
        for (const bucket of [expected, expected.byCategory[item.category]]) {
            bucket.total += 1;
            bucket[key] += 1;
        }
    }
    return expected;
}

const sameCounts = (actual, expected) =>
    ["total", "solved", "inProgress", "notStarted"].every((key) => actual[key] === expected[key]);

async function testProgressApi() {
    const owner = api(await loginAs("progresstest"));
    const other = api(await loginAs("progresstest2"));
    const jobIds = [];

    try {
        // Fresh user state: remove jobs left over from an earlier failed run
        for (const job of (await owner("GET", "/api/jobs")).data?.jobs || []) {
            await owner("DELETE", `/api/jobs/${job.id}`);
        }

        // --- Auth ---
        check("progress requires authentication", (await fetch(url + "/api/progress")).status === 401);

        // --- No jobs ---
        const empty = await owner("GET", "/api/progress");
        check("no jobs gives empty progress",
            empty.status === 200 && empty.data.jobs.length === 0 && empty.data.overall.total === 0);

        // --- Setup: two jobs with plans, one without ---
        const frontendId = await createTaggedJob(owner, "Frontend", ["React", "JavaScript", "teamwork"]);
        const backendId = await createTaggedJob(owner, "Backend", ["Python", "leadership"]);
        const noPlanId = await createTaggedJob(owner, "No plan yet", ["CSS"]);
        jobIds.push(frontendId, backendId, noPlanId);
        const frontendPlan = (await owner("POST", `/api/jobs/${frontendId}/plan`, { size: 10 })).data.plan;
        const backendPlan = (await owner("POST", `/api/jobs/${backendId}/plan`, { size: 6 })).data.plan;

        // --- Before any attempts ---
        const fresh = (await owner("GET", `/api/jobs/${frontendId}/progress`)).data;
        check("a new plan is 0% with every item not started",
            fresh.percentComplete === 0 && fresh.total === 10 && fresh.notStarted === 10 && fresh.hasPlan === true);

        // --- Record a mix of attempts ---
        const [t1, t2, t3] = frontendPlan.items.filter((item) => item.category === "technical");
        const [b1] = frontendPlan.items.filter((item) => item.category === "behavioral");
        await owner("POST", `/api/plan-items/${t1.id}/attempts`, { status: "solved" });
        await owner("POST", `/api/plan-items/${t2.id}/attempts`, { status: "in_progress" });
        // t3: solved first, then a newer in_progress attempt -> counts as in progress
        await owner("POST", `/api/plan-items/${t3.id}/attempts`, { status: "solved" });
        await owner("POST", `/api/plan-items/${t3.id}/attempts`, { status: "in_progress" });
        // b1: in progress, then edited to solved -> the edit makes it the latest
        const b1Attempt = (await owner("POST", `/api/plan-items/${b1.id}/attempts`, { status: "in_progress" })).data.attempt;
        await owner("POST", `/api/plan-items/${b1.id}/attempts`, { status: "not_started" });
        await owner("PUT", `/api/attempts/${b1Attempt.id}`, { status: "solved" });
        await owner("POST", `/api/plan-items/${backendPlan.items[0].id}/attempts`, { status: "solved" });

        // --- Numbers match raw attempts ---
        const frontend = (await owner("GET", `/api/jobs/${frontendId}/progress`)).data;
        const frontendExpected = await expectedFromRawAttempts(owner, frontendPlan);
        check("job progress matches raw attempts", sameCounts(frontend, frontendExpected));
        check("technical progress matches raw attempts",
            sameCounts(frontend.byCategory.technical, frontendExpected.byCategory.technical));
        check("behavioral progress matches raw attempts",
            sameCounts(frontend.byCategory.behavioral, frontendExpected.byCategory.behavioral));
        check("frontend: 2 of 10 solved = 20%", frontend.solved === 2 && frontend.percentComplete === 20);
        check("a newer attempt replaces an older status", frontend.inProgress === 2);
        check("editing an attempt makes it the latest", frontend.byCategory.behavioral.solved === 1);

        const all = (await owner("GET", "/api/progress")).data;
        check("overview lists every job, newest first",
            JSON.stringify(all.jobs.map((job) => job.jobId)) === JSON.stringify([noPlanId, backendId, frontendId]));
        const backendExpected = await expectedFromRawAttempts(owner, backendPlan);
        check("overall totals add up both plans",
            all.overall.total === frontendExpected.total + backendExpected.total
            && all.overall.solved === frontendExpected.solved + backendExpected.solved);
        check("overall percent is solved / total",
            all.overall.percentComplete === Math.floor((all.overall.solved * 100) / all.overall.total));
        const noPlan = all.jobs.find((job) => job.jobId === noPlanId);
        check("a job without a plan shows hasPlan false and 0%",
            noPlan.hasPlan === false && noPlan.total === 0 && noPlan.percentComplete === 0);
        check("each job in the overview matches its own endpoint",
            sameCounts(all.jobs.find((job) => job.jobId === frontendId), frontend));

        // --- Plan items agree with progress ---
        const planNow = (await owner("GET", `/api/jobs/${frontendId}/plan`)).data.plan;
        check("plan item statuses agree with progress",
            planNow.items.filter((item) => item.status === "solved").length === frontend.solved);

        // --- Deleting an attempt updates progress ---
        const t1Attempts = (await owner("GET", `/api/plan-items/${t1.id}/attempts`)).data.attempts;
        await owner("DELETE", `/api/attempts/${t1Attempts[0].id}`);
        const afterDelete = (await owner("GET", `/api/jobs/${frontendId}/progress`)).data;
        check("deleting an attempt updates progress",
            afterDelete.solved === 1 && afterDelete.notStarted === frontend.notStarted + 1);

        // --- Validation and other users ---
        check("bad jobId returns 400", (await owner("GET", "/api/jobs/abc/progress")).status === 400);
        check("huge jobId returns 400", (await owner("GET", "/api/jobs/99999999999/progress")).status === 400);
        check("unknown job returns 404", (await owner("GET", "/api/jobs/999999999/progress")).status === 404);
        check("another user cannot see a job's progress (404)",
            (await other("GET", `/api/jobs/${frontendId}/progress`)).status === 404);
        const otherAll = (await other("GET", "/api/progress")).data;
        check("another user's overview does not include these jobs",
            !otherAll.jobs.some((job) => jobIds.includes(job.jobId)));
    } catch (error) {
        console.error("FAIL: " + error.message);
        failures++;
    } finally {
        for (const jobId of jobIds) {
            await owner("DELETE", `/api/jobs/${jobId}`);
        }
    }

    if (failures > 0) {
        console.error(`${failures} progress test(s) failed`);
        process.exitCode = 1;
    } else {
        console.log("All progress tests passed!");
    }
}

await testProgressApi();
