// Progress aggregation (T30)
//
// Pure functions: they take plan items with their current status and return counts.
// An item's status is the status of its most recently saved attempt, or
// "not_started" if it has none (the same rule GET /api/jobs/:jobId/plan uses).
// An item counts as complete when its status is "solved".

export const CATEGORIES = ["technical", "behavioral"];

function emptyCounts() {
    return { total: 0, solved: 0, inProgress: 0, notStarted: 0, percentComplete: 0 };
}

function addItem(counts, status) {
    counts.total += 1;
    if (status === "solved") {
        counts.solved += 1;
    } else if (status === "in_progress") {
        counts.inProgress += 1;
    } else {
        counts.notStarted += 1;
    }
}

// Whole-number percent, rounded down so 99.6% never shows as 100% before everything is solved
export function percent(solved, total) {
    return total > 0 ? Math.floor((solved * 100) / total) : 0;
}

/**
 * Count items overall and per category.
 * @param {Array<{category: string, status: string}>} items
 * @returns {{total, solved, inProgress, notStarted, percentComplete, byCategory: {technical, behavioral}}}
 */
export function summarizeItems(items) {
    const overall = emptyCounts();
    const byCategory = Object.fromEntries(CATEGORIES.map((category) => [category, emptyCounts()]));

    for (const item of items) {
        addItem(overall, item.status);
        if (byCategory[item.category]) {
            addItem(byCategory[item.category], item.status);
        }
    }

    for (const counts of [overall, ...Object.values(byCategory)]) {
        counts.percentComplete = percent(counts.solved, counts.total);
    }
    return { ...overall, byCategory };
}

/**
 * Group database rows (one per plan item, or one with item fields null for a job
 * without a plan or with an empty plan) into per-job progress plus overall totals.
 * Jobs keep the order the rows arrive in.
 *
 * @param {Array<{job_id, title, company, plan_id, item_id, category, status}>} rows
 */
export function summarizeJobs(rows) {
    const jobs = new Map();
    for (const row of rows) {
        if (!jobs.has(row.job_id)) {
            jobs.set(row.job_id, {
                jobId: row.job_id,
                title: row.title,
                company: row.company,
                hasPlan: row.plan_id !== null && row.plan_id !== undefined,
                items: []
            });
        }
        if (row.item_id !== null && row.item_id !== undefined) {
            jobs.get(row.job_id).items.push({ category: row.category, status: row.status });
        }
    }

    const allItems = [];
    const jobList = [...jobs.values()].map(({ items, ...job }) => {
        allItems.push(...items);
        return { ...job, ...summarizeItems(items) };
    });

    return { overall: summarizeItems(allItems), jobs: jobList };
}
