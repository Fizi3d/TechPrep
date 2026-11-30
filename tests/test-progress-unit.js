// Unit tests for progress aggregation (T30). No database needed.
// Run with: node --test tests/test-progress-unit.js
import { test } from "node:test";
import assert from "node:assert/strict";

import { percent, summarizeItems, summarizeJobs } from "../lib/progress.js";

const item = (category, status) => ({ category, status });

test("percent rounds down and handles zero", () => {
    assert.equal(percent(0, 0), 0);
    assert.equal(percent(0, 5), 0);
    assert.equal(percent(1, 3), 33);
    assert.equal(percent(2, 3), 66);
    assert.equal(percent(199, 200), 99, "never shows 100% before everything is solved");
    assert.equal(percent(5, 5), 100);
});

test("summarizeItems counts each status overall and per category", () => {
    const result = summarizeItems([
        item("technical", "solved"),
        item("technical", "in_progress"),
        item("technical", "not_started"),
        item("technical", "solved"),
        item("behavioral", "solved"),
        item("behavioral", "not_started")
    ]);
    assert.deepEqual(result, {
        total: 6, solved: 3, inProgress: 1, notStarted: 2, percentComplete: 50,
        byCategory: {
            technical: { total: 4, solved: 2, inProgress: 1, notStarted: 1, percentComplete: 50 },
            behavioral: { total: 2, solved: 1, inProgress: 0, notStarted: 1, percentComplete: 50 }
        }
    });
});

test("summarizeItems with no items is all zeros", () => {
    const zero = { total: 0, solved: 0, inProgress: 0, notStarted: 0, percentComplete: 0 };
    assert.deepEqual(summarizeItems([]), { ...zero, byCategory: { technical: zero, behavioral: zero } });
});

test("unknown statuses count as not started", () => {
    const result = summarizeItems([item("technical", null), item("technical", "weird")]);
    assert.equal(result.notStarted, 2);
    assert.equal(result.percentComplete, 0);
});

test("summarizeJobs groups rows per job and totals them", () => {
    const rows = [
        { job_id: 2, title: "Frontend", company: "A", plan_id: 7, item_id: 1, category: "technical", status: "solved" },
        { job_id: 2, title: "Frontend", company: "A", plan_id: 7, item_id: 2, category: "behavioral", status: "in_progress" },
        { job_id: 1, title: "Backend", company: null, plan_id: 8, item_id: 3, category: "technical", status: "solved" },
        { job_id: 1, title: "Backend", company: null, plan_id: 8, item_id: 4, category: "technical", status: "solved" },
        { job_id: 3, title: "No plan yet", company: "C", plan_id: null, item_id: null, category: null, status: "not_started" }
    ];
    const { overall, jobs } = summarizeJobs(rows);

    assert.deepEqual(jobs.map((job) => job.jobId), [2, 1, 3], "keeps row order");
    assert.equal(jobs[0].percentComplete, 50);
    assert.equal(jobs[0].byCategory.behavioral.inProgress, 1);
    assert.equal(jobs[1].percentComplete, 100);
    assert.deepEqual(
        { hasPlan: jobs[2].hasPlan, total: jobs[2].total, percentComplete: jobs[2].percentComplete },
        { hasPlan: false, total: 0, percentComplete: 0 },
        "a job without a plan counts nothing (its placeholder row is not an item)"
    );
    assert.deepEqual(
        { total: overall.total, solved: overall.solved, percentComplete: overall.percentComplete },
        { total: 4, solved: 3, percentComplete: 75 }
    );
    assert.equal(overall.byCategory.technical.total, 3);
});

test("summarizeJobs with no jobs", () => {
    const { overall, jobs } = summarizeJobs([]);
    assert.deepEqual(jobs, []);
    assert.equal(overall.total, 0);
});

test("a plan with no items still counts as having a plan", () => {
    const { jobs } = summarizeJobs([
        { job_id: 1, title: "x", company: null, plan_id: 4, item_id: null, category: null, status: "not_started" }
    ]);
    assert.equal(jobs[0].hasPlan, true);
    assert.equal(jobs[0].total, 0);
});
