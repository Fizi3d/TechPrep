import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get } from '../api/client.js'
import PageHeader from '../components/PageHeader.jsx'
import { Meter, StatusBar, StatusLegend } from '../components/ProgressBars.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'
import '../styles/progress.css'

const CATEGORIES = [
  { key: 'technical', label: 'Technical' },
  { key: 'behavioral', label: 'Behavioral' },
]

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function OverallCard({ overall }) {
  return (
    <div className="card">
      <h2>Overall progress</h2>
      <div className="hero-figure">
        <span className="hero-value">{overall.percentComplete}%</span>
        <span className="muted">complete</span>
      </div>
      <Meter solved={overall.solved} total={overall.total} label="Overall progress" />
      <p className="figures">
        {overall.solved} of {plural(overall.total, 'question')} solved · {overall.inProgress} in progress ·{' '}
        {overall.notStarted} not started
      </p>

      <div className="category-progress">
        {CATEGORIES.map(({ key, label }) => {
          const counts = overall.byCategory[key]
          return (
            <div key={key}>
              <div className="category-row-label">
                <span>{label}</span>
                <span>
                  {counts.solved} / {counts.total} · {counts.percentComplete}%
                </span>
              </div>
              <Meter solved={counts.solved} total={counts.total} label={`${label} progress`} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function JobProgress({ job }) {
  const planLink = `/plan?job=${job.jobId}`
  return (
    <li className="job-progress">
      <div className="job-progress-head">
        <span className="job-progress-title">
          {job.title}
          {job.company && <span className="muted"> · {job.company}</span>}
        </span>
        {job.total > 0 && <span className="job-progress-percent">{job.percentComplete}%</span>}
      </div>

      {job.total > 0 ? (
        <>
          <StatusBar
            solved={job.solved}
            inProgress={job.inProgress}
            total={job.total}
            label={`${job.title} progress`}
          />
          <div className="job-progress-foot">
            <span>
              {job.solved} of {job.total} solved
              {job.inProgress > 0 && ` · ${job.inProgress} in progress`}
            </span>
            <span>
              Technical {job.byCategory.technical.solved}/{job.byCategory.technical.total} · Behavioral{' '}
              {job.byCategory.behavioral.solved}/{job.byCategory.behavioral.total}
            </span>
            <Link to={planLink}>Open plan</Link>
          </div>
        </>
      ) : (
        <div className="job-progress-foot">
          <span>No prep plan yet</span>
          <Link to={planLink}>Create a plan</Link>
        </div>
      )}
    </li>
  )
}

function DashboardPage() {
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let ignore = false
    get('/api/progress')
      .then((data) => {
        if (!ignore) setProgress(data)
      })
      .catch((err) => {
        if (!ignore) setError(err)
      })
    return () => {
      ignore = true
    }
  }, [])

  let content
  if (error?.status === 401) {
    content = (
      <div className="card">
        <p className="status">
          <Link to="/login">Log in</Link> to see your prep progress.
        </p>
      </div>
    )
  } else if (error) {
    content = (
      <div className="card">
        <ErrorMessage message={error.message} />
      </div>
    )
  } else if (!progress) {
    content = (
      <div className="card">
        <Loading message="Loading your progress..." />
      </div>
    )
  } else if (progress.jobs.length === 0) {
    content = (
      <div className="card">
        <h2>No job postings yet</h2>
        <p className="muted">
          Add a job posting and generate a prep plan, then your progress shows up here.
        </p>
        <p>
          <Link className="button" to="/jobs">
            Add a job posting
          </Link>
        </p>
      </div>
    )
  } else {
    content = (
      <>
        <div className="dashboard-top">
          <OverallCard overall={progress.overall} />
          <div className="card">
            <h2>Job postings</h2>
            <p className="hero-figure">
              <span className="hero-value">{progress.jobs.length}</span>
            </p>
            <p className="figures">
              {plural(progress.jobs.filter((job) => job.hasPlan).length, 'prep plan')} ·{' '}
              {progress.jobs.filter((job) => job.total > 0 && job.solved === job.total).length} completed
            </p>
          </div>
        </div>

        <div className="card">
          <h2>Progress by job posting</h2>
          <StatusLegend />
          <ul className="job-progress-list">
            {progress.jobs.map((job) => (
              <JobProgress key={job.jobId} job={job} />
            ))}
          </ul>
        </div>
      </>
    )
  }

  return (
    <section>
      <PageHeader title="Dashboard" description="Your interview prep at a glance." />
      {content}
    </section>
  )
}

export default DashboardPage
