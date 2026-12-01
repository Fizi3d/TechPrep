
-- Here we add tags from CodePrep repostory 

INSERT INTO tags (name)
VALUES
    ('JavaScript'),
    ('TypeScript'),
    ('React'),
    ('Python'),
    ('Node.js'),
    ('Databases & SQL'),
    ('HTTP & APIs'),
    ('Web Platform'),
    ('Algorithms'),
    ('Data Structures'),
    ('Operating Systems'),
    ('Networking'),
    ('Security'),
    ('System Design'),
    ('Backend Development'),
    ('Behavioral'),
    ('Teamwork'),
    ('Leadership'),
    ('Communication'),
    ('Conflict Resolution'),
    ('Adaptability'),
    ('Problem Solving'),
    ('Time Management'),
    ('Failure'),
    ('Ethics'),
    ('Accountability'),
    ('Feedback'),
    ('Working Under Pressure'),
    ('Decision Making'),
    ('Project Management')
ON CONFLICT (name) DO NOTHING;
