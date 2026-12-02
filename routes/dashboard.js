
import { Router } from "express";
import pool from "../db.js";
import requireAuth from "../middleware/requireAuth.js";

const dashboardRouter = Router();

dashboardRouter.get("/", requireAuth, async (req, res) => {
    const userId = req.user.id;

    try {
        const jobs = await pool.query(
            `SELECT COUNT(*)::int AS total
             FROM job_descriptions
             WHERE user_id = $1`,
            [userId]
        );

        const answers = await pool.query(
            `SELECT COUNT(*)::int AS total
             FROM user_answers
             WHERE user_id = $1`,
            [userId]
        );

        const plans = await pool.query(
            `SELECT COUNT(*)::int AS total
             FROM prep_plans
             WHERE user_id = $1`,
            [userId]
        );

        const progress = await pool.query(
            `SELECT
                COUNT(*)::int AS total,
                COUNT(*) FILTER (
                    WHERE latest.status = 'solved'
                )::int AS completed,
                COUNT(*) FILTER (
                    WHERE latest.status = 'in_progress'
                )::int AS in_progress
             FROM prep_plan_items i
             JOIN prep_plans p ON p.id = i.plan_id
             LEFT JOIN LATERAL (
                 SELECT status
                 FROM attempts
                 WHERE plan_item_id = i.id
                 AND user_id = $1
                 ORDER BY updated_at DESC, id DESC
                 LIMIT 1
             ) latest ON true
             WHERE p.user_id = $1`,
            [userId]
        );

        const recentAnswers = await pool.query(
            `SELECT
                q.id AS question_id,
                q.question_text,
                q.difficulty,
                ua.updated_at
             FROM user_answers ua
             JOIN questions q ON q.id = ua.question_id
             WHERE ua.user_id = $1
             ORDER BY ua.updated_at DESC
             LIMIT 5`,
            [userId]
        );

        const recentJobs = await pool.query(
            `SELECT id, title, company, status, updated_at
             FROM job_descriptions
             WHERE user_id = $1
             ORDER BY updated_at DESC
             LIMIT 5`,
            [userId]
        );

        const total = progress.rows[0].total;
        const completed = progress.rows[0].completed;
        const inProgress = progress.rows[0].in_progress;

        const percentage = total > 0
            ? Math.round(completed / total * 100)
            : 0;

        return res.json({
            totalJobs: jobs.rows[0].total,
            questionsAnswered: answers.rows[0].total,
            totalPlans: plans.rows[0].total,
            progress: {
                total,
                completed,
                inProgress,
                notStarted: total - completed - inProgress,
                percentage
            },
            recentAnswers: recentAnswers.rows,
            recentJobs: recentJobs.rows
        });

    } catch (error) {
        console.error("Error loading dashboard:", error);

        return res.status(500).json({
            error: "Could not load dashboard"
        });
    }
});

export default dashboardRouter;
