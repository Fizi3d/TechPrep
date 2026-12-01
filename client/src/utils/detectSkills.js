
const aliases = {
  javascript: ['js', 'ecmascript'],
  typescript: ['ts'],
  python: ['python3'],
  react: ['react.js', 'reactjs'],
  node: ['node.js', 'nodejs'],
  'node.js': ['nodejs', 'node'],
  express: ['express.js', 'expressjs'],
  postgresql: ['postgres'],
  mongodb: ['mongo'],
  'c++': ['cpp'],
  'c#': ['csharp'],
  html: ['html5'],
  css: ['css3'],
  git: ['github', 'gitlab', 'version control'],
  docker: ['containerization', 'containers'],
  kubernetes: ['k8s'],
  aws: ['amazon web services'],
  oop: ['object-oriented programming', 'object oriented programming'],
  api: ['apis', 'rest api', 'restful api'],
  rest: ['restful', 'rest api', 'restful api'],
  algorithms: ['algorithm design', 'algorithmic'],
  'data structures': ['data structure'],
  testing: ['unit testing', 'integration testing', 'automated testing'],
  agile: ['scrum', 'kanban'],
  teamwork: ['team player', 'collaboration', 'collaborative'],
  communication: ['communication skills', 'verbal communication', 'written communication'],
  leadership: ['team leader', 'leading teams', 'mentoring'],
  'problem solving': ['problem-solving', 'analytical thinking'],
  adaptability: ['adaptable', 'flexibility'],
  'time management': ['prioritization', 'meeting deadlines'],
  debugging: ['troubleshooting', 'debug'],
  security: ['cybersecurity', 'application security'],
  'ci/cd': ['continuous integration', 'continuous delivery', 'continuous deployment']
}

function containsSkill(text, skill) {
  const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  const pattern = new RegExp(
    `(^|[^a-z0-9_+#])${escaped}($|[^a-z0-9_+#])`,
    'i'
  )

  return pattern.test(text)
}

export function detectSkills(description, tags) {
  if (!description || !Array.isArray(tags)) {
    return []
  }

  const detected = []

  for (const tag of tags) {
    const name = tag.name.toLowerCase().trim()
    const keywords = [name, ...(aliases[name] || [])]

    const matches = keywords.some((keyword) =>
      containsSkill(description, keyword)
    )

    if (matches) {
      detected.push(tag.id)
    }
  }

  return detected
}
