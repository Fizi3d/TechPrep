
import test from "node:test";
import assert from "node:assert/strict";
import { detectSkills } from "../client/src/utils/detectSkills.js";

const tags = [
    { id: 1, name: "Python" },
    { id: 2, name: "Java" },
    { id: 3, name: "JavaScript" },
    { id: 4, name: "React" },
    { id: 5, name: "SQL" },
    { id: 6, name: "Git" },
    { id: 7, name: "Docker" },
    { id: 8, name: "teamwork" },
    { id: 9, name: "C++" },
    { id: 10, name: "C" },
    { id: 11, name: "PostgreSQL" },
    { id: 12, name: "OOP" }
];

test("Detects multiple skills", () => {
    const result = detectSkills(
        "Experience with Python, React and SQL",
        tags
    );

    assert.deepEqual(result, [1, 4, 5]);
});

test("Detection is case insensitive", () => {
    const result = detectSkills("PYTHON and docker", tags);

    assert.deepEqual(result, [1, 7]);
});

test("Detects alternative skill names", () => {
    const result = detectSkills(
        "Experience with JS, React.js and version control",
        tags
    );

    assert.deepEqual(result, [3, 4, 6]);
});

test("Does not confuse Java with JavaScript", () => {
    const result = detectSkills("JavaScript developer", tags);

    assert.deepEqual(result, [3]);
});

test("Detects soft skills", () => {
    const result = detectSkills(
        "Strong collaboration skills and a team player",
        tags
    );

    assert.deepEqual(result, [8]);
});

test("Does not return duplicate skills", () => {
    const result = detectSkills(
        "Python, Python and Python3",
        tags
    );

    assert.deepEqual(result, [1]);
});

test("Handles empty descriptions", () => {
    assert.deepEqual(detectSkills("", tags), []);
});

test("Handles descriptions without matching skills", () => {
    assert.deepEqual(
        detectSkills("Looking for a motivated employee", tags),
        []
    );
});

test("Only returns available database tags", () => {
    assert.deepEqual(
        detectSkills("Experience with Kubernetes and AWS", tags),
        []
    );
});

test("Detects C++ without incorrectly detecting C", () => {
    assert.deepEqual(detectSkills("C++ developer", tags), [9]);
});

test("Detects database aliases", () => {
    assert.deepEqual(detectSkills("Experience with Postgres", tags), [11]);
});

test("Detects computer science concepts", () => {
    assert.deepEqual(
        detectSkills("Object-oriented programming experience", tags),
        [12]
    );
});

test("Handles an empty tag list", () => {
    assert.deepEqual(detectSkills("Python and React", []), []);
});
