// Integration tests for the attempts API (T28).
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

async function testAttemptsApi() {
    const owner = api(await loginAs("attempttest"));
    const other = api(await loginAs("attempttest2"));
    let jobId;

    try {
        // --- Setup: a tagged job with a prep plan ---
        const created = await owner("POST", "/api/jobs", {
            title: "Attempt Test Engineer",
            content: "React and teamwork"
        });
        jobId = created.data?.job?.id;
        const tagList = (await owner("GET", "/api/tags")).data?.tags || [];
        for (const name of ["React", "teamwork"]) {
            const tagId = tagList.find((tag) => tag.name === name)?.id;
            await owner("POST", `/api/jobs/${jobId}/tags`, { tagId });
        }
        const planRes = await owner("POST", `/api/jobs/${jobId}/plan`, { size: 6, behavioralShare: 0.5 });
        const items = planRes.data?.plan?.items || [];
        const technical = items.find((item) => item.category === "technical");
        const behavioral = items.find((item) => item.category === "behavioral");
        check("setup: plan has technical and behavioral items", planRes.status === 201 && technical && behavioral);
        check("new plan items start as not_started with no attempts",
            items.every((item) => item.status === "not_started" && item.attemptCount === 0));

        // --- Auth ---
        const unauthed = await fetch(`${url}/api/plan-items/${technical.id}/attempts`);
        check("attempts require authentication", unauthed.status === 401);

        // --- Create ---
        const first = await owner("POST", `/api/plan-items/${technical.id}/attempts`, {
            status: "in_progress",
            notes: "Need to review useEffect cleanup"
        });
        check("POST records an attempt (201)", first.status === 201);
        const attempt = first.data?.attempt;
        check("attempt has status, notes and timestamps",
            attempt?.status === "in_progress" && attempt.notes === "Need to review useEffect cleanup"
            && attempt.createdAt && attempt.updatedAt && attempt.star === null);

        const defaults = await owner("POST", `/api/plan-items/${technical.id}/attempts`, {});
        check("POST with an empty body defaults to in_progress",
            defaults.status === 201 && defaults.data.attempt.status === "in_progress");

        const star = { situation: "Group project", task: "Ship on time", action: "Split the work", result: "Shipped early" };
        const behavioralAttempt = await owner("POST", `/api/plan-items/${behavioral.id}/attempts`, {
            status: "solved",
            star
        });
        check("POST saves a STAR answer on a behavioral item",
            behavioralAttempt.status === 201 && JSON.stringify(behavioralAttempt.data.attempt.star) === JSON.stringify(star));

        // --- Validation ---
        const bad = (body) => owner("POST", `/api/plan-items/${technical.id}/attempts`, body);
        check("STAR answer on a technical item returns 400", (await bad({ star })).status === 400);
        check("unknown status returns 400", (await bad({ status: "done" })).status === 400);
        check("non-text notes return 400", (await bad({ notes: 42 })).status === 400);
        check("notes over the limit return 400", (await bad({ notes: "x".repeat(10001) })).status === 400);
        check("star that is not an object returns 400",
            (await owner("POST", `/api/plan-items/${behavioral.id}/attempts`, { star: "text" })).status === 400);
        check("bad itemId returns 400", (await owner("GET", "/api/plan-items/abc/attempts")).status === 400);
        check("unknown item returns 404", (await owner("GET", "/api/plan-items/999999999/attempts")).status === 404);

        // --- List ---
        const list = await owner("GET", `/api/plan-items/${technical.id}/attempts`);
        check("GET lists the item's attempts, newest first",
            list.status === 200 && list.data.attempts.length === 2 && list.data.attempts[0].id === defaults.data.attempt.id);

        // --- Edit ---
        const edited = await owner("PUT", `/api/attempts/${attempt.id}`, { status: "solved" });
        check("PUT updates only the fields sent",
            edited.status === 200 && edited.data.attempt.status === "solved"
            && edited.data.attempt.notes === "Need to review useEffect cleanup");
        check("PUT moves updatedAt forward",
            new Date(edited.data.attempt.updatedAt) >= new Date(attempt.updatedAt));
        const cleared = await owner("PUT", `/api/attempts/${attempt.id}`, { notes: "" });
        check("PUT with blank notes clears them", cleared.data?.attempt.notes === null);
        check("PUT with an empty body returns 400",
            (await owner("PUT", `/api/attempts/${attempt.id}`, {})).status === 400);
        check("PUT with a STAR answer on a technical attempt returns 400",
            (await owner("PUT", `/api/attempts/${attempt.id}`, { star })).status === 400);
        const starEdit = await owner("PUT", `/api/attempts/${behavioralAttempt.data.attempt.id}`, {
            star: { result: "Shipped two days early" }
        });
        check("PUT can change one STAR field",
            starEdit.data?.attempt.star.result === "Shipped two days early"
            && starEdit.data.attempt.star.situation === "Group project");

        // --- Status shows up on the plan ---
        const plan = (await owner("GET", `/api/jobs/${jobId}/plan`)).data?.plan;
        const technicalItem = plan?.items.find((item) => item.id === technical.id);
        check("plan item status is its latest attempt's status",
            technicalItem?.status === "solved" && technicalItem.attemptCount === 2);

        // --- Other users ---
        check("another user cannot list attempts (404)",
            (await other("GET", `/api/plan-items/${technical.id}/attempts`)).status === 404);
        check("another user cannot add an attempt (404)",
            (await other("POST", `/api/plan-items/${technical.id}/attempts`, { status: "solved" })).status === 404);
        check("another user cannot edit an attempt (404)",
            (await other("PUT", `/api/attempts/${attempt.id}`, { status: "not_started" })).status === 404);
        check("another user cannot delete an attempt (404)",
            (await other("DELETE", `/api/attempts/${attempt.id}`)).status === 404);
        const afterOther = await owner("GET", `/api/plan-items/${technical.id}/attempts`);
        check("the owner's attempts are unchanged",
            afterOther.data?.attempts.find((a) => a.id === attempt.id)?.status === "solved");

        // --- Delete ---
        const deleted = await owner("DELETE", `/api/attempts/${defaults.data.attempt.id}`);
        check("DELETE removes an attempt", deleted.status === 200);
        check("deleted attempt is gone from the list",
            (await owner("GET", `/api/plan-items/${technical.id}/attempts`)).data?.attempts.length === 1);
        check("deleting again returns 404",
            (await owner("DELETE", `/api/attempts/${defaults.data.attempt.id}`)).status === 404);

        // --- Regenerating the plan keeps attempts on items that stay ---
        await owner("POST", `/api/jobs/${jobId}/plan`);
        check("attempts survive regenerating the plan",
            (await owner("GET", `/api/plan-items/${technical.id}/attempts`)).data?.attempts.length === 1);

        // --- Deleting the job removes its attempts ---
        await owner("DELETE", `/api/jobs/${jobId}`);
        check("attempts are gone after the job is deleted",
            (await owner("PUT", `/api/attempts/${attempt.id}`, { status: "solved" })).status === 404);
        jobId = null;
    } catch (error) {
        console.error("FAIL: " + error.message);
        failures++;
    } finally {
        if (jobId) {
            await owner("DELETE", `/api/jobs/${jobId}`);
        }
    }

    if (failures > 0) {
        console.error(`${failures} attempts test(s) failed`);
        process.exitCode = 1;
    } else {
        console.log("All attempts tests passed!");
    }
}

await testAttemptsApi();
