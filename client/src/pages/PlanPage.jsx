import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { get, post } from '../api/client.js'
import PageHeader from '../components/PageHeader.jsx'
import PlanQuestion from '../components/PlanQuestion.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'
import { NEW_PLAN_SIZE } from '../constants/plans.js'
import '../styles/plan.css'

const SECTIONS = [
  { key: 'technical', title: 'Technical questions' },
  { key: 'behavioral', title: 'Behavioral questions' },
]

function PlanPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [jobs, setJobs] = useState(null)
  const [jobsError, setJobsError] = useState(null)
  // { jobId, plan } once loaded; plan is null when the job has no plan yet
  const [planState, setPlanState] = useState(null)
  const [planError, setPlanError] = useState(null)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    let ignore = false
    get('/api/jobs')
      .then((data) => {
        if (!ignore) setJobs(data.jobs)
      })
      .catch((err) => {
        if (ignore) return
        if (err.status === 401) navigate('/login')
        else setJobsError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [navigate])

  // The job in ?job=, or the newest job if none is chosen
  const requestedId = Number(searchParams.get('job'))
  const job = jobs?.find((j) => j.id === requestedId) || jobs?.[0] || null
  const jobId = job?.id ?? null

  useEffect(() => {
    if (jobId === null) return
    let ignore = false
    get(`/api/jobs/${jobId}/plan`)
      .then((data) => {
        if (!ignore) {
          setPlanError(null)
          setPlanState({ jobId, plan: data.plan })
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

  const generate = useCallback(async () => {
    if (jobId === null) return
    setGenerating(true)
    setPlanError(null)
    try {
      const hasPlan = planState?.jobId === jobId && planState.plan
      const data = await post(`/api/jobs/${jobId}/plan`, hasPlan ? {} : { size: NEW_PLAN_SIZE })
      setPlanState({ jobId, plan: data.plan })
    } catch (err) {
      setPlanError(err.message)
    } finally {
      setGenerating(false)
    }
  }, [jobId, planState])

  function chooseJob(event) {
    setSearchParams({ job: event.target.value })
  }

  let content
  if (jobsError) {
    content = <div className="card"><ErrorMessage message={jobsError} /></div>
  } else if (!jobs) {
    content = <div className="card"><Loading message="Loading your job postings..." /></div>
  } else if (jobs.length === 0) {
    content = (
      <div className="card">
        <h2>No job postings yet</h2>
        <p className="muted">
          Save a job posting with a few tags (like React or teamwork) and a prep plan is built for it.
        </p>
        <p>
          <Link className="button" to="/jobs">Add a job posting</Link>
        </p>
      </div>
    )
  } else {
    const loaded = planState?.jobId === jobId
    const plan = loaded ? planState.plan : undefined
    const hasTags = job.tags?.length > 0

    content = (
      <>
        <div className="card plan-toolbar">
          <label className="plan-job-picker">
            Job posting
            <select value={jobId} onChange={chooseJob}>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}{j.company ? ` · ${j.company}` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="plan-job-tags">
            {hasTags ? (
              job.tags.map((tag) => <span key={tag} className="tag-chip tag-chip-static">{tag}</span>)
            ) : (
              <span className="muted">This posting has no tags yet.</span>
            )}
          </div>
          {plan && (
            <button type="button" className="button button-secondary" onClick={generate} disabled={generating}>
              {generating ? 'Regenerating...' : 'Regenerate plan'}
            </button>
          )}
        </div>

        {planError && <div className="card"><ErrorMessage message={planError} /></div>}

        {!loaded && !planError && <div className="card"><Loading message="Loading prep plan..." /></div>}

        {loaded && !plan && (
          <div className="card">
            <h2>No prep plan yet</h2>
            {hasTags ? (
              <>
                <p className="muted">
                  Build a plan of about {NEW_PLAN_SIZE} questions picked for this posting's tags.
                </p>
                <button type="button" className="button" onClick={generate} disabled={generating}>
                  {generating ? 'Generating...' : 'Generate prep plan'}
                </button>
              </>
            ) : (
              <p className="muted">
                Add tags to this posting on the <Link to="/jobs">Jobs page</Link> so we know which
                questions to pick.
              </p>
            )}
          </div>
        )}

        {plan && (
          <>
            <p className="result-count muted">
              {plan.summary.total} questions · {plan.summary.technical} technical · {plan.summary.behavioral}{' '}
              behavioral · {plan.items.filter((item) => item.status === 'solved').length} solved
              {plan.summary.uncoveredTags.length > 0 && (
                <> · No questions yet for: {plan.summary.uncoveredTags.join(', ')}</>
              )}
            </p>
            {SECTIONS.map(({ key, title }) => {
              const items = plan.items.filter((item) => item.category === key)
              if (items.length === 0) return null
              return (
                <section key={key} className="plan-section">
                  <h2>{title}</h2>
                  <ol className="plan-list">
                    {items.map((item) => (
                      <PlanQuestion key={item.id} item={item} />
                    ))}
                  </ol>
                </section>
              )
            })}
          </>
        )}
      </>
    )
  }

  return (
    <section>
      <PageHeader
        title="Prep Plan"
        description="The questions to practice for each job posting, picked from its tags."
      />
      {content}
    </section>
  )
}

export default PlanPage
