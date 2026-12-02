
import { useEffect, useState } from 'react'
import { get, post, put } from '../api/client.js'
import { typeLabel } from '../constants/questions.js'

const STATUS_LABELS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  solved: 'Solved',
}

const ASSESSMENT_LABELS = {
  correct: 'Correct',
  partial: 'Partially correct',
  incorrect: 'Incorrect',
}

function CodeBlock({ code, highlightLines = [] }) {
  const lines = code.split('\n')

  return (
    <pre className="code-block">
      <code>
        {lines.map((line, index) => (
          <span
            key={index}
            className={highlightLines.includes(index + 1)
              ? 'code-line code-line-highlight'
              : 'code-line'}
          >
            <span className="code-line-number">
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

function AnswerBody({ question }) {
  const data = question.answer_data || {}

  const correctIds = data.correctOptionIds ||
    (data.correctOptionId ? [data.correctOptionId] : [])

  const correctOptions = (data.options || []).filter(
    (option) => correctIds.includes(option.id)
  )

  return (
    <div className="answer">
      {correctOptions.length > 0 && (
        <p>
          <strong>Correct:</strong>{' '}
          {correctOptions.map(
            (option) => `(${option.id}) ${option.text}`
          ).join('; ')}
        </p>
      )}

      {typeof data.value === 'boolean' && (
        <p>
          <strong>Answer:</strong> {data.value ? 'True' : 'False'}
        </p>
      )}

      {data.expectedOutput !== undefined && (
        <>
          <p><strong>Output:</strong></p>
          <pre className="code-block">
            <code>{data.expectedOutput}</code>
          </pre>
        </>
      )}

      {Array.isArray(data.buggyLines) && data.code && (
        <>
          <p>
            <strong>Buggy lines:</strong>{' '}
            {data.buggyLines.join(', ')}
          </p>

          <CodeBlock
            code={data.code}
            highlightLines={data.buggyLines}
          />
        </>
      )}

      {question.answer_text && (
        <p className="answer-text">
          {question.answer_text}
        </p>
      )}

      {question.explanation && (
        <p className="answer-explanation">
          <strong>Explanation:</strong> {question.explanation}
        </p>
      )}
    </div>
  )
}

function PlanQuestion({ item, onAttemptSaved }) {
  const { question } = item

  const [answer, setAnswer] = useState('')
  const [attempts, setAttempts] = useState([])
  const [currentAttempt, setCurrentAttempt] = useState(null)
  const [status, setStatus] = useState(item.status || 'not_started')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [feedbackLoading, setFeedbackLoading] = useState(false)

  useEffect(() => {
    let ignore = false

    get(`/api/plan-items/${item.id}/attempts`)
      .then((data) => {
        if (ignore) return

        setAttempts(data.attempts)

        const latest = data.attempts[0]

        if (latest) {
          setStatus(latest.status)

          if (latest.answerText) {
            setAnswer(latest.answerText)
            setCurrentAttempt(latest)
          }
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.message)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [item.id])

  async function handleSubmit(event) {
    event.preventDefault()

    if (!answer.trim() || saving || currentAttempt) return

    setSaving(true)
    setError('')

    try {
      const data = await post(
        `/api/plan-items/${item.id}/attempts`,
        {
          answerText: answer.trim(),
          status: 'in_progress',
        }
      )

      setCurrentAttempt(data.attempt)
      setAttempts((previous) => [data.attempt, ...previous])
      setStatus(data.attempt.status)

      if (onAttemptSaved) {
        onAttemptSaved(item.id, data.attempt)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleFeedback() {
    if (!currentAttempt || feedbackLoading) return

    setFeedbackLoading(true)
    setError('')
    setFeedback(null)

    try {
      const data = await post(
        `/api/attempts/${currentAttempt.id}/feedback`
      )

      setCurrentAttempt(data.attempt)
      setFeedback({
        text: data.attempt.aiFeedback,
        score: data.attempt.aiScore,
      })

      setAttempts((previous) =>
        previous.map((attempt) =>
          attempt.id === data.attempt.id
            ? data.attempt
            : attempt
        )
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setFeedbackLoading(false)
    }
  }

  async function handleAssessment(assessment) {
    if (!currentAttempt || saving) return

    setSaving(true)
    setError('')

    try {
      const data = await put(
        `/api/attempts/${currentAttempt.id}`,
        {
          assessment,
          status: assessment === 'correct'
            ? 'solved'
            : 'in_progress',
        }
      )

      setCurrentAttempt(data.attempt)

      setAttempts((previous) =>
        previous.map((attempt) =>
          attempt.id === data.attempt.id
            ? data.attempt
            : attempt
        )
      )

      setStatus(data.attempt.status)

      if (onAttemptSaved) {
        onAttemptSaved(item.id, data.attempt)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function handleRetry() {
    setAnswer('')
    setCurrentAttempt(null)
    setError('')
    setShowHistory(false)
  }

  return (
    <li className="card plan-item">
      <div className="plan-item-head">
        <span className="plan-item-number">
          {item.position}
        </span>

        <div className="question-meta">
          {question.difficulty && (
            <span className={`badge badge-${question.difficulty}`}>
              {question.difficulty}
            </span>
          )}

          <span className="muted">
            {typeLabel(question.question_type)}
          </span>

          <span className={`plan-status plan-status-${status}`}>
            {STATUS_LABELS[status]}
          </span>
        </div>
      </div>

      <p className="question-text">
        {question.question_text}
      </p>

      <QuestionBody question={question} />

      {item.matchedTags.length > 0 && (
        <p className="plan-item-match">
          Matches your posting: {item.matchedTags.join(', ')}
        </p>
      )}

      {error && (
        <p className="practice-error">{error}</p>
      )}

      {loading ? (
        <p className="muted">Loading your attempts...</p>
      ) : (
        <form
          className="practice-form"
          onSubmit={handleSubmit}
        >
          <label htmlFor={`answer-${item.id}`}>
            Your answer
          </label>

          <textarea
            id={`answer-${item.id}`}
            className="practice-textarea"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Write your answer in your own words..."
            rows={6}
            maxLength={10000}
            disabled={saving || currentAttempt !== null}
          />

          {!currentAttempt && (
            <button
              type="submit"
              className="button"
              disabled={saving || !answer.trim()}
            >
              {saving ? 'Submitting...' : 'Submit answer'}
            </button>
          )}
        </form>
      )}

      {currentAttempt && (
        <div className="practice-result">
          <div className="practice-ai-feedback">
            <button
              type="button"
              className="button"
              onClick={handleFeedback}
              disabled={feedbackLoading}
            >
              {feedbackLoading ? 'Generating feedback...' : 'Get AI feedback'}
            </button>

            {feedback && (
              <div className="practice-feedback-result">
                <h3>AI feedback</h3>

                {feedback.score !== null && (
                  <p>
                    <strong>Score:</strong> {feedback.score}/10
                  </p>
                )}

                <p>{feedback.text}</p>
              </div>
            )}
          </div>
          <h3>Expected answer</h3>

          <AnswerBody question={question} />

          <div className="practice-assessment">
            <h3>How did you do?</h3>

            <p className="muted">
              Compare your response with the expected answer.
            </p>

            <div className="practice-assessment-buttons">
              {Object.entries(ASSESSMENT_LABELS).map(
                ([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`practice-choice practice-${value} ${
                      currentAttempt.assessment === value
                        ? 'practice-selected'
                        : ''
                    }`}
                    disabled={saving}
                    onClick={() => handleAssessment(value)}
                  >
                    {label}
                  </button>
                )
              )}
            </div>
          </div>

          {currentAttempt.assessment && (
            <div className="practice-result-footer">
              <p className={`practice-feedback practice-${currentAttempt.assessment}`}>
                Result: {ASSESSMENT_LABELS[currentAttempt.assessment]}
              </p>

              <button
                type="button"
                className="button button-secondary"
                onClick={handleRetry}
                disabled={saving}
              >
                Try again
              </button>
            </div>
          )}
        </div>
      )}

      {attempts.some((attempt) => attempt.answerText) && (
        <div className="practice-history">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setShowHistory(!showHistory)}
          >
            {showHistory
              ? 'Hide previous attempts'
              : 'View previous attempts'}
          </button>

          {showHistory && (
            <div className="practice-history-list">
              {attempts.filter(
                (attempt) => attempt.answerText
              ).map((attempt) => (
                <div
                  key={attempt.id}
                  className="practice-history-item"
                >
                  <div className="practice-history-header">
                    <span className="muted">
                      {new Date(attempt.createdAt).toLocaleString()}
                    </span>

                    <span className={`practice-feedback practice-${attempt.assessment || 'pending'}`}>
                      {ASSESSMENT_LABELS[attempt.assessment] || 'Not assessed'}
                    </span>
                  </div>

                  <p>{attempt.answerText}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export default PlanQuestion
