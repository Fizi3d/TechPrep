
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { get, post } from '../api/client.js'
import PageHeader from '../components/PageHeader.jsx'
import PlanQuestion from '../components/PlanQuestion.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'
import { NEW_PLAN_SIZE } from '../constants/plans.js'
import '../styles/plan.css'

function PlanPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [jobs, setJobs] = useState(null)
  const [jobsError, setJobsError] = useState(null)
  const [planState, setPlanState] = useState(null)
  const [planError, setPlanError] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)

  useEffect(() => {
    let ignore = false

    get('/api/jobs')
      .then((data) => {
        if (!ignore) setJobs(data.jobs)
      })
      .catch((err) => {
        if (ignore) return

        if (err.status === 401) {
          navigate('/login')
        } else {
          setJobsError(err.message)
        }
      })

    return () => {
      ignore = true
    }
  }, [navigate])

  const requestedId = Number(searchParams.get('job'))

  const job = jobs?.find((j) => j.id === requestedId)
    || jobs?.[0]
    || null

  const jobId = job?.id ?? null

  useEffect(() => {
    if (jobId === null) return

    let ignore = false

    get(`/api/jobs/${jobId}/plan`)
      .then((data) => {
        if (!ignore) {
          setPlanError(null)
          setPlanState({ jobId, plan: data.plan })
          setCurrentIndex(0)
        }
      })
      .catch((err) => {
        if (ignore) return

        if (err.status === 404) {
          setPlanError(null)
          setPlanState({ jobId, plan: null })
        } else {
          setPlanError(err.message)
        }
      })

    return () => {
      ignore = true
    }
  }, [jobId])

  async function generate() {
    if (jobId === null) return

    const hasPlan = planState?.jobId === jobId && planState.plan

    if (hasPlan && !window.confirm(
      'Regenerating this plan may delete its previous attempts. Continue?'
    )) {
      return
    }

    setGenerating(true)
    setPlanError(null)

    try {
      const data = await post(
        `/api/jobs/${jobId}/plan`,
        hasPlan ? {} : { size: NEW_PLAN_SIZE }
      )

      setPlanState({ jobId, plan: data.plan })
      setCurrentIndex(0)
    } catch (err) {
      setPlanError(err.message)
    } finally {
      setGenerating(false)
    }
  }

  function chooseJob(event) {
    setCurrentIndex(0)
    setPlanError(null)
    setSearchParams({ job: event.target.value })
  }

  function handleAttemptSaved(itemId, attempt) {
    setPlanState((previous) => {
      if (!previous?.plan) return previous

      return {
        ...previous,
        plan: {
          ...previous.plan,
          items: previous.plan.items.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: attempt.status,
                  assessment: attempt.assessment,
                }
              : item
          ),
        },
      }
    })
  }

  let content

  if (jobsError) {
    content = (
      <div className="card">
        <ErrorMessage message={jobsError} />
      </div>
    )
  } else if (!jobs) {
    content = (
      <div className="card">
        <Loading message="Loading your job postings..." />
      </div>
    )
  } else if (jobs.length === 0) {
    content = (
      <div className="card">
        <h2>No job postings yet</h2>

        <p className="muted">
          Save a job posting with relevant skills to create
          your personalized prep plan.
        </p>

        <Link className="button" to="/jobs">
          Add a job posting
        </Link>
      </div>
    )
  } else {
    const loaded = planState?.jobId === jobId
    const plan = loaded ? planState.plan : undefined
    const hasTags = job.tags?.length > 0
    const items = plan?.items || []
    const currentItem = items[currentIndex]

    const solved = items.filter(
      (item) => item.status === 'solved'
    ).length

    const percentage = items.length > 0
      ? Math.round((solved / items.length) * 100)
      : 0

    content = (
      <>
        <div className="card plan-toolbar">
          <label className="plan-job-picker">
            Job posting

            <select
              value={jobId}
              onChange={chooseJob}
              disabled={generating}
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                  {j.company ? ` · ${j.company}` : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="plan-job-tags">
            {hasTags ? (
              job.tags.map((tag) => (
                <span
                  key={tag}
                  className="tag-chip tag-chip-static"
                >
                  {tag}
                </span>
              ))
            ) : (
              <span className="muted">
                This posting has no tags yet.
              </span>
            )}
          </div>

          {plan && (
            <button
              type="button"
              className="button button-secondary"
              onClick={generate}
              disabled={generating}
            >
              {generating
                ? 'Regenerating...'
                : 'Regenerate plan'}
            </button>
          )}
        </div>

        {planError && (
          <div className="card">
            <ErrorMessage message={planError} />
          </div>
        )}

        {!loaded && !planError && (
          <div className="card">
            <Loading message="Loading prep plan..." />
          </div>
        )}

        {loaded && !plan && (
          <div className="card">
            <h2>No prep plan yet</h2>

            {hasTags ? (
              <>
                <p className="muted">
                  Build a personalized plan with about
                  {' '}{NEW_PLAN_SIZE} questions.
                </p>

                <button
                  type="button"
                  className="button"
                  onClick={generate}
                  disabled={generating}
                >
                  {generating
                    ? 'Generating...'
                    : 'Generate prep plan'}
                </button>
              </>
            ) : (
              <p className="muted">
                Add skills to this posting on the
                {' '}<Link to="/jobs">Jobs page</Link>.
              </p>
            )}
          </div>
        )}

        {plan && items.length === 0 && (
          <div className="card">
            <h2>No matching questions</h2>

            <p className="muted">
              Try adding more relevant skills to your job
              posting and regenerate the plan.
            </p>
          </div>
        )}

        {plan && items.length > 0 && (
          <div className="practice-layout">
            <div className="card practice-navigation">
              <div className="practice-navigation-header">
                <div>
                  <h2>Your prep plan</h2>

                  <p className="muted">
                    {plan.summary.technical} technical
                    {' · '}
                    {plan.summary.behavioral} behavioral
                  </p>
                </div>

                <span className="practice-progress-label">
                  {solved}/{items.length} solved
                </span>
              </div>

              <div className="practice-progress-track">
                <div
                  className="practice-progress-fill"
                  style={{ width: `${percentage}%` }}
                />
              </div>

              <div className="practice-question-numbers">
                {items.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`practice-number ${
                      item.status || 'not_started'
                    } ${
                      index === currentIndex
                        ? 'practice-active'
                        : ''
                    }`}
                    onClick={() => setCurrentIndex(index)}
                    aria-label={`Question ${index + 1}`}
                    aria-current={
                      index === currentIndex ? 'step' : undefined
                    }
                    disabled={generating}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>

              <div className="practice-legend">
                <span>Not started</span>
                <span>In progress</span>
                <span>Solved</span>
              </div>

              {plan.summary.uncoveredTags.length > 0 && (
                <p className="muted">
                  No questions yet for:
                  {' '}{plan.summary.uncoveredTags.join(', ')}
                </p>
              )}
            </div>

            {currentItem && (
              <>
                <div className="practice-question-header">
                  <span className="muted">
                    Question {currentIndex + 1} of {items.length}
                  </span>

                  <span className="practice-category">
                    {currentItem.category === 'technical'
                      ? 'Technical question'
                      : 'Behavioral question'}
                  </span>
                </div>

                <ol className="plan-list">
                  <PlanQuestion
                    key={currentItem.id}
                    item={currentItem}
                    onAttemptSaved={handleAttemptSaved}
                  />
                </ol>

                <div className="practice-navigation-footer">
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={currentIndex === 0 || generating}
                    onClick={() =>
                      setCurrentIndex(currentIndex - 1)
                    }
                  >
                    Previous question
                  </button>

                  {currentIndex < items.length - 1 ? (
                    <button
                      type="button"
                      className="button"
                      disabled={generating}
                      onClick={() =>
                        setCurrentIndex(currentIndex + 1)
                      }
                    >
                      Next question
                    </button>
                  ) : (
                    <Link className="button" to="/dashboard">
                      Back to dashboard
                    </Link>
                  )}
                </div>

                {solved === items.length && (
                  <div className="card practice-completed">
                    <h2>Prep plan completed!</h2>

                    <p>
                      You have successfully solved every
                      question in this plan.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </>
    )
  }

  return (
    <section>
      <PageHeader
        title="Prep Plan"
        description="Practice interview questions selected for your job posting."
      />

      {content}
    </section>
  )
}

export default PlanPage
