-- This table is where we gonna store user information 
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users
ADD COLUMN IF NOT EXISTS username VARCHAR(50) UNIQUE;

ALTER TABLE users
ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user'
CHECK (role IN ('user', 'admin'));

-- here we store interview questions from different sources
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

--this is the different topics for each question 
CREATE TABLE IF NOT EXISTS tags (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL
);

-- this connect interview questions with their tags
CREATE TABLE IF NOT EXISTS question_tags (
    question_id INTEGER REFERENCES questions(id),
    tag_id INTEGER REFERENCES tags(id),
    PRIMARY KEY (question_id, tag_id)
);

CREATE TABLE IF NOT EXISTS job_descriptions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  company VARCHAR(255),
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_job_descriptions_user_id ON job_descriptions(user_id);

CREATE TABLE IF NOT EXISTS job_description_tags (
  job_id INT NOT NULL REFERENCES job_descriptions(id) ON DELETE CASCADE,
  tag_id INT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (job_id, tag_id)
);

ALTER TABLE job_descriptions
ADD COLUMN IF NOT EXISTS link TEXT;

ALTER TABLE job_descriptions
ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE job_descriptions
ADD COLUMN IF NOT EXISTS status VARCHAR(30)
NOT NULL DEFAULT 'saved'
CHECK (
    status IN (
        'saved',
        'preparing',
        'applied',
        'interviewing',
        'accepted',
        'rejected'
    )
);
CREATE TABLE IF NOT EXISTS user_answers (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, question_id)
);
