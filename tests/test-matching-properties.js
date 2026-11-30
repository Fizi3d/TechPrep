// More unit tests for the tag-matching algorithm (T27). No database needed.
//
// tests/test-matching.js checks specific examples. This file checks rules that
// must hold for *every* plan, across many generated question banks, and runs
// the algorithm on the real question files in db/data.
//
// Run with: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

import { buildPrepPlan, categoryOf, scoreQuestion } from "../lib/matching.js";

// Small seeded random number generator (mulberry32), so every run sees the same banks
function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const TAG_POOL = ["React", "JavaScript", "TypeScript", "CSS", "SQL", "Python", "Docker", "git",
    "teamwork", "communication", "leadership", "conflict-resolution", "testing", "linux"];
const DIFFICULTIES = ["intro", "easy", "medium", "hard", "expert", null];
const TECH_TYPES = ["MCQ_SINGLE", "MCQ_MULTI", "TRUE_FALSE", "SHORT_ANSWER", "FLASHCARD", "FIND_THE_BUG", "CODE_OUTPUT"];

function pick(random, list) {
    return list[Math.floor(random() * list.length)];
}

function pickSome(random, list, max) {
    const count = Math.floor(random() * (max + 1));
    return Array.from({ length: count }, () => pick(random, list));
}

function randomCase(random, tag) {
    return random() < 0.3 ? tag.toUpperCase() : tag;
}

function generateCase(seed) {
    const random = seededRandom(seed);
    const bankSize = Math.floor(random() * 60);
    const questions = Array.from({ length: bankSize }, (_, i) => ({
        id: i + 1 + Math.floor(random() * 3) * 1000,
        question_type: random() < 0.35 ? "BEHAVIORAL" : pick(random, TECH_TYPES),
        difficulty: pick(random, DIFFICULTIES),
        tags: pickSome(random, TAG_POOL, 4).map((tag) => randomCase(random, tag))
    }));
    const postingTags = pickSome(random, TAG_POOL, 5).map((tag) => randomCase(random, tag));
    const options = {
        size: 1 + Math.floor(random() * 30),
        behavioralShare: Math.round(random() * 100) / 100
    };
    return { questions, postingTags, options };
}

function shuffled(list, seed) {
    const random = seededRandom(seed);
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

const CASES = 300;
const LEVEL = { intro: 0, easy: 0, medium: 1, hard: 2, expert: 2 };
const levelOf = (difficulty) => LEVEL[difficulty] ?? 1;

test(`every plan follows the rules (${CASES} generated banks)`, () => {
    for (let seed = 1; seed <= CASES; seed++) {
        const { questions, postingTags, options } = generateCase(seed);
        const plan = buildPrepPlan(postingTags, questions, options);
        const byId = new Map();
        for (const q of questions) {
            if (!byId.has(q.id)) byId.set(q.id, q);
        }
        const where = `seed ${seed}`;
        const ids = plan.items.map((item) => item.questionId);

        // Size and summary
        assert.ok(plan.items.length <= options.size, `${where}: plan is not bigger than asked`);
        assert.equal(plan.summary.size, plan.items.length, `${where}: summary size`);
        assert.equal(plan.summary.technical + plan.summary.behavioral, plan.items.length, `${where}: summary counts`);
        assert.equal(new Set(ids).size, ids.length, `${where}: no question twice`);
        assert.deepEqual(plan.items.map((item) => item.position), ids.map((_, i) => i + 1), `${where}: positions`);

        // Every item is a real question with the right category and score
        for (const item of plan.items) {
            const q = byId.get(item.questionId);
            assert.ok(q, `${where}: item ${item.questionId} comes from the bank`);
            assert.equal(item.category, categoryOf(q), `${where}: category`);
            assert.equal(item.score, scoreQuestion(postingTags, q).score, `${where}: score`);
            if (item.category === "technical") {
                assert.ok(item.score > 0, `${where}: technical items must match a posting tag`);
            }
        }

        // Order: technical before behavioral, each easier to harder
        const categories = plan.items.map((item) => item.category);
        assert.ok(categories.lastIndexOf("technical") < categories.indexOf("behavioral")
            || !categories.includes("behavioral") || !categories.includes("technical"), `${where}: category order`);
        for (const category of ["technical", "behavioral"]) {
            const levels = plan.items.filter((i) => i.category === category).map((i) => levelOf(i.difficulty));
            assert.deepEqual(levels, [...levels].sort((a, b) => a - b), `${where}: ${category} difficulty order`);
        }

        // Nothing is left out that should have fit
        const hasTags = plan.summary.postingTags.length > 0;
        const matchedTechnical = [...byId.values()]
            .filter((q) => categoryOf(q) === "technical" && scoreQuestion(postingTags, q).score > 0).length;
        const behavioralInBank = [...byId.values()].filter((q) => categoryOf(q) === "behavioral").length;
        if (!hasTags) {
            assert.equal(plan.items.length, 0, `${where}: no tags means an empty plan`);
            continue;
        }
        const quota = Math.min(Math.round(options.size * options.behavioralShare), behavioralInBank);
        assert.ok(plan.summary.behavioral >= Math.min(quota, options.size), `${where}: behavioral quota is filled`);
        assert.equal(plan.summary.technical, Math.min(options.size - quota, matchedTechnical), `${where}: technical slots`);
    }
});

test(`input order never changes the plan (${CASES} generated banks)`, () => {
    for (let seed = 1; seed <= CASES; seed++) {
        const { questions, postingTags, options } = generateCase(seed);
        // Duplicate ids keep the first copy, so only shuffle banks without duplicates
        if (new Set(questions.map((q) => q.id)).size !== questions.length) {
            continue;
        }
        const plan = buildPrepPlan(postingTags, questions, options);
        const again = buildPrepPlan(shuffled(postingTags, seed), shuffled(questions, seed + 7), options);
        assert.deepEqual(again, plan, `seed ${seed}`);
    }
});

// Load the real question files the same way the db/import-*.js scripts do:
// the technology name becomes a tag, difficultyLabel and type become columns.
function loadRealBank() {
    let nextId = 1;
    const bank = [];
    for (const file of readdirSync(new URL("../db/data/", import.meta.url)).sort()) {
        if (!file.endsWith(".json")) continue;
        const data = JSON.parse(readFileSync(new URL(`../db/data/${file}`, import.meta.url), "utf8"));
        for (const q of data.questions) {
            bank.push({
                id: nextId++,
                question_type: q.type,
                difficulty: q.difficultyLabel,
                tags: [q.technologyName, ...q.tags]
            });
        }
    }
    return bank;
}

test("real question bank: a frontend posting gets a full, balanced plan", () => {
    const bank = loadRealBank();
    assert.ok(bank.length >= 100, "question files load");

    const tags = ["React", "JavaScript", "TypeScript", "CSS", "teamwork", "communication"];
    const plan = buildPrepPlan(tags, bank);
    assert.equal(plan.items.length, 15);
    assert.equal(plan.summary.technical, 10);
    assert.equal(plan.summary.behavioral, 5);
    assert.deepEqual(plan.summary.uncoveredTags, [], "every posting tag gets at least one question");

    const technicalLevels = new Set(plan.items.filter((i) => i.category === "technical").map((i) => levelOf(i.difficulty)));
    assert.deepEqual([...technicalLevels].sort(), [0, 1, 2], "technical questions span easier, medium and harder");
});

test("real question bank: a backend posting covers each technology", () => {
    const plan = buildPrepPlan(["Databases & SQL", "Python", "Docker", "Git", "leadership"], loadRealBank());
    assert.equal(plan.items.length, 15);
    assert.deepEqual(plan.summary.uncoveredTags, []);
});

test("real question bank: unknown tags give a behavioral-only plan", () => {
    const plan = buildPrepPlan(["cobol"], loadRealBank());
    assert.equal(plan.summary.technical, 0);
    // 30% of 15 = 5 general behavioral questions, since every interview has a behavioral round
    assert.equal(plan.summary.behavioral, 5);
    assert.equal(plan.summary.unmatchedBehavioral, 5);
    assert.deepEqual(plan.summary.uncoveredTags, ["cobol"]);
});
