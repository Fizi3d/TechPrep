import { typeLabel } from '../constants/questions.js'

const STATUS_LABELS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  solved: 'Solved',
}

function CodeBlock({ code, highlightLines = [] }) {
  const lines = code.split('\n')
  return (
    <pre className="code-block">
      <code>
        {lines.map((line, index) => (
          <span
            key={index}
            className={highlightLines.includes(index + 1) ? 'code-line code-line-highlight' : 'code-line'}
          >
            <span className="code-line-number" aria-hidden="true">
              {index + 1}
            </span>
            {line}
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  )
}

// What the learner needs to see to attempt the question (code, options)
function QuestionBody({ question }) {
  const data = question.answer_data || {}
  return (
    <>
      {data.code && <CodeBlock code={data.code} />}
      {Array.isArray(data.options) && (
        <ol className="option-list" type="a">
          {data.options.map((option) => (
            <li key={option.id}>{option.text}</li>
          ))}
        </ol>
      )}
    </>
  )
}

// The answer, hidden until the learner asks for it
function AnswerBody({ question }) {
  const data = question.answer_data || {}
  const correctIds = data.correctOptionIds || (data.correctOptionId ? [data.correctOptionId] : [])
  const correctOptions = (data.options || []).filter((option) => correctIds.includes(option.id))

  return (
    <div className="answer">
      {correctOptions.length > 0 && (
        <p>
          <strong>Correct:</strong> {correctOptions.map((option) => `(${option.id}) ${option.text}`).join('; ')}
        </p>
      )}
      {typeof data.value === 'boolean' && (
        <p>
          <strong>Answer:</strong> {data.value ? 'True' : 'False'}
        </p>
      )}
      {data.expectedOutput !== undefined && (
        <>
          <p>
            <strong>Output:</strong>
          </p>
          <pre className="code-block">
            <code>{data.expectedOutput}</code>
          </pre>
        </>
      )}
      {Array.isArray(data.buggyLines) && data.code && (
        <>
          <p>
            <strong>Buggy line{data.buggyLines.length > 1 ? 's' : ''}:</strong> {data.buggyLines.join(', ')}
          </p>
          <CodeBlock code={data.code} highlightLines={data.buggyLines} />
        </>
      )}
      {question.answer_text && <p className="answer-text">{question.answer_text}</p>}
      {question.explanation && (
        <p className="answer-explanation">
          <strong>Why:</strong> {question.explanation}
        </p>
      )}
    </div>
  )
}

function PlanQuestion({ item }) {
  const { question } = item
  return (
    <li className="card plan-item">
      <div className="plan-item-head">
        <span className="plan-item-number">{item.position}</span>
        <div className="question-meta">
          {question.difficulty && (
            <span className={`badge badge-${question.difficulty}`}>{question.difficulty}</span>
          )}
          <span className="muted">{typeLabel(question.question_type)}</span>
          <span className={`plan-status plan-status-${item.status || 'not_started'}`}>
            {STATUS_LABELS[item.status] || STATUS_LABELS.not_started}
          </span>
        </div>
      </div>

      <p className="question-text">{question.question_text}</p>
      <QuestionBody question={question} />

      {item.matchedTags.length > 0 && (
        <p className="plan-item-match">
          Matches your posting: {item.matchedTags.join(', ')}
        </p>
      )}

      <details className="answer-toggle">
        <summary>Show answer</summary>
        <AnswerBody question={question} />
      </details>
    </li>
  )
}

export default PlanQuestion
