
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    username VARCHAR(50) UNIQUE,
    role TEXT NOT NULL DEFAULT 'user'
        CHECK (role IN ('user', 'admin')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS questions (
    id SERIAL PRIMARY KEY,
    question_text TEXT NOT NULL,
    answer_text TEXT,
    answer_data JSONB,
    explanation TEXT,
    difficulty VARCHAR(20),
    question_type VARCHAR(30),
    source_company VARCHAR(100),
    source_name VARCHAR(100),
    source_url TEXT,
    source_question_id VARCHAR(100),
    UNIQUE (source_name, source_question_id)
);

CREATE TABLE IF NOT EXISTS tags (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS question_tags (
    question_id INTEGER REFERENCES questions(id),
    tag_id INTEGER REFERENCES tags(id),
    PRIMARY KEY (question_id, tag_id)
);

CREATE TABLE IF NOT EXISTS job_descriptions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    company VARCHAR(255),
    content TEXT NOT NULL,
    link TEXT,
    notes TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'saved'
        CHECK (
            status IN (
                'saved',
                'preparing',
                'applied',
                'interviewing',
                'accepted',
                'rejected'
            )
        ),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_job_descriptions_user_id
ON job_descriptions(user_id);

CREATE TABLE IF NOT EXISTS job_description_tags (
    job_id INTEGER NOT NULL
        REFERENCES job_descriptions(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL
        REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (job_id, tag_id)
);

CREATE TABLE IF NOT EXISTS prep_plans (
    id SERIAL PRIMARY KEY,
    job_id INTEGER UNIQUE NOT NULL
        REFERENCES job_descriptions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    size INTEGER NOT NULL,
    behavioral_share NUMERIC NOT NULL DEFAULT 0.3,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prep_plan_items (
    id SERIAL PRIMARY KEY,
    plan_id INTEGER NOT NULL
        REFERENCES prep_plans(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL
        REFERENCES questions(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    category TEXT NOT NULL,
    score INTEGER NOT NULL,
    matched_tags TEXT[] NOT NULL,
    UNIQUE (plan_id, question_id),
    UNIQUE (plan_id, position)
);

CREATE TABLE IF NOT EXISTS attempts (
    id SERIAL PRIMARY KEY,
    plan_item_id INTEGER NOT NULL
        REFERENCES prep_plan_items(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'not_started',
    notes TEXT,
    star_situation TEXT,
    star_task TEXT,
    star_action TEXT,
    star_result TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_answers (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL
        REFERENCES questions(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, question_id)
);

ALTER TABLE attempts
ADD COLUMN IF NOT EXISTS ai_feedback TEXT,
ADD COLUMN IF NOT EXISTS ai_score INT CHECK (ai_score BETWEEN 0 AND 10),
ADD COLUMN IF NOT EXISTS ai_feedback_at TIMESTAMP;
ALTER TABLE attempts
ADD COLUMN IF NOT EXISTS answer_text TEXT;

ALTER TABLE attempts
ADD COLUMN IF NOT EXISTS assessment TEXT
CHECK (
    assessment IN (
        'correct',
        'partial',
        'incorrect'
    )
);
