import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { get } from '../api/client.js'
import PageHeader from '../components/PageHeader.jsx'
import { ErrorMessage, Loading } from '../components/Status.jsx'

function DashboardPage() {
  const [dashboard, setDashboard] = useState(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    get('/api/dashboard')
      .then(setDashboard)
      .catch((err) => {
        if (err.status === 401) {
          navigate('/login')
        } else {
          setError(err.message)
        }
      })
  }, [navigate])

  if (error) {
    return <ErrorMessage message={error} />
  }

  if (!dashboard) {
    return <Loading message="Loading dashboard..." />
  }

  const progress = dashboard.progress

  return (
    <section className="dashboard-page">
      <PageHeader
        title="Dashboard"
        description="Your interview preparation at a glance."
      />

      <div className="dashboard-welcome">
        <h2>Prepare for your next opportunity</h2>

        <p>
          Practice interview questions and build a preparation
          plan for your target roles.
        </p>

        <div className="dashboard-actions">
          <Link to="/plan" className="button">
            Continue preparing
          </Link>

          <Link to="/questions" className="button button-secondary">
            Browse questions
          </Link>
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="card dashboard-stat">
          <span>Questions answered</span>
          <h2>{dashboard.questionsAnswered}</h2>
          <Link to="/questions">Practice questions</Link>
        </div>

        <div className="card dashboard-stat">
          <span>Saved jobs</span>
          <h2>{dashboard.totalJobs}</h2>
          <Link to="/jobs">Manage jobs</Link>
        </div>

        <div className="card dashboard-stat">
          <span>Prep plans</span>
          <h2>{dashboard.totalPlans}</h2>
          <Link to="/plan">View plans</Link>
        </div>

        <div className="card dashboard-stat">
          <span>Completed plan questions</span>
          <h2>{progress.completed}</h2>
          <span className="muted">Across all plans</span>
        </div>
      </div>

      <div className="card dashboard-progress">
        <div className="dashboard-section-header">
          <div>
            <h2>Preparation progress</h2>
            <p className="muted">Across all your prep plans</p>
          </div>

          <strong className="dashboard-percentage">
            {progress.percentage}%
          </strong>
        </div>

        <div
          className="dashboard-progress-track"
          role="progressbar"
          aria-label="Preparation progress"
          aria-valuenow={progress.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="dashboard-progress-fill"
            style={{ width: `${progress.percentage}%` }}
          />
        </div>

        <p className="muted">
          {progress.completed} of {progress.total} questions completed
        </p>

        <div className="dashboard-progress-stats">
          <div>
            <span className="dashboard-dot completed" />
            <strong>{progress.completed}</strong> Completed
          </div>

          <div>
            <span className="dashboard-dot in-progress" />
            <strong>{progress.inProgress}</strong> In progress
          </div>

          <div>
            <span className="dashboard-dot not-started" />
            <strong>{progress.notStarted}</strong> Not started
          </div>
        </div>
      </div>

      <div className="dashboard-activity-grid">
        <div className="card dashboard-activity">
          <div className="dashboard-section-header">
            <h2>Recent practice</h2>
            <Link to="/questions">View questions</Link>
          </div>

          {dashboard.recentAnswers.length === 0 ? (
            <div className="dashboard-empty">
              <h3>No answers yet</h3>
              <p className="muted">
                Practice a question to start tracking your activity.
              </p>
              <Link to="/questions" className="button">
                Start practicing
              </Link>
            </div>
          ) : (
            dashboard.recentAnswers.map((answer) => (
              <div
                className="dashboard-activity-item"
                key={answer.question_id}
              >
                <div>
                  <p>{answer.question_text}</p>
                  <span className="muted">
                    {new Date(answer.updated_at).toLocaleDateString()}
                  </span>
                </div>

                <span className={`badge badge-${answer.difficulty}`}>
                  {answer.difficulty}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="card dashboard-activity">
          <div className="dashboard-section-header">
            <h2>Recent job postings</h2>
            <Link to="/jobs">View all</Link>
          </div>

          {dashboard.recentJobs.length === 0 ? (
            <div className="dashboard-empty">
              <h3>No saved jobs</h3>
              <p className="muted">
                Save a job posting to create a personalized prep plan.
              </p>
              <Link to="/jobs" className="button">
                Add a job
              </Link>
            </div>
          ) : (
            dashboard.recentJobs.map((job) => (
              <div
                className="dashboard-activity-item"
                key={job.id}
              >
                <div>
                  <h3>{job.title}</h3>

                  <p className="muted">
                    {job.company || 'Company not specified'}
                  </p>

                  <span className={`job-status job-status-${job.status}`}>
                    {job.status}
                  </span>
                </div>

                <Link
                  to={`/plan?job=${job.id}`}
                  className="dashboard-plan-link"
                >
                  Prep plan →
                </Link>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}

export default DashboardPage
