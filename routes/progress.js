import { Router } from "express";
import pool from "../db.js";

import requireAuth from "../middleware/requireAuth.js";
import { summarizeJobs } from "../lib/progress.js";

// Progress (T30). Mounted at /api, so the routes are
//   GET /api/progress               every job description of the user, plus overall totals
//   GET /api/jobs/:jobId/progress   one job description
const progressRouter = Router();

// One row per plan item with its current status. Jobs without a plan (or with an
// empty plan) still get one row, with the item columns null.
async function loadProgressRows(userId, jobId = null) {
    const result = await pool.query(
        `SELECT j.id AS job_id, j.title, j.company, p.id AS plan_id,
            i.id AS item_id, i.category,
            COALESCE(latest.status, 'not_started') AS status
        FROM job_descriptions j
        LEFT JOIN prep_plans p ON p.job_id = j.id
        LEFT JOIN prep_plan_items i ON i.plan_id = p.id
        -- an item's status is the status of its most recently saved attempt
        LEFT JOIN LATERAL (
            SELECT a.status FROM attempts a
            WHERE a.plan_item_id = i.id
            ORDER BY a.updated_at DESC, a.id DESC
            LIMIT 1
        ) latest ON true
        WHERE j.user_id = $1 AND ($2::int IS NULL OR j.id = $2)
        ORDER BY j.created_at DESC, j.id DESC, i.position`,
        [userId, jobId]
    );
    return result.rows;
}

progressRouter.get("/progress", requireAuth, async (req, res) => {
    try {
        return res.json(summarizeJobs(await loadProgressRows(req.user.id)));
    } catch (error) {
        console.error("Error loading progress:", error);
        return res.status(500).json({ error: "Could not load progress" });
    }
});

progressRouter.get("/jobs/:jobId/progress", requireAuth, async (req, res) => {
    const jobId = Number(req.params.jobId);
    if (!Number.isInteger(jobId) || jobId < 1 || jobId > 2147483647) {
        return res.status(400).json({ error: "jobId must be a positive whole number" });
    }

    try {
        const { jobs } = summarizeJobs(await loadProgressRows(req.user.id, jobId));
        if (jobs.length === 0) {
            return res.status(404).json({ error: "Job description not found" });
        }
        return res.json(jobs[0]);
    } catch (error) {
        console.error("Error loading job progress:", error);
        return res.status(500).json({ error: "Could not load progress" });
    }
});

export default progressRouter;
