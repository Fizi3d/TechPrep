import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { get, post, put, del } from '../api/client.js'
import PageHeader from '../components/PageHeader.jsx'
import { NEW_PLAN_SIZE } from '../constants/plans.js'
import { detectSkills } from '../utils/detectSkills.js'

const emptyJob = {
  title: '',
  company: '',
  content: '',
  link: '',
  notes: '',
  status: 'saved'
}

const statuses = [
  'saved',
  'preparing',
  'applied',
  'interviewing',
  'accepted',
  'rejected'
]

function JobsPage() {
  const [jobs, setJobs] = useState([])
  const [tags, setTags] = useState([])
  const [selectedTags, setSelectedTags] = useState([])
  const [form, setForm] = useState({ ...emptyJob })
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  // Job whose prep plan was just built, so the message can link to it
  const [planJobId, setPlanJobId] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  async function loadJobs() {
    const data = await get('/api/jobs')
    setJobs(data.jobs)
  }

  useEffect(() => {
    async function loadData() {
      try {
        const jobData = await get('/api/jobs')
        const tagData = await get('/api/tags')

        setJobs(jobData.jobs)
        setTags(tagData.tags)

      } catch (err) {
        setError(err.message)

      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [])

  function handleChange(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    })
  }

  function handleDetectSkills() {
  const detected = detectSkills(
    `${form.title} ${form.content}`,
    tags
  )

  setSelectedTags((previous) => [
    ...new Set([...previous, ...detected])
  ])
}

  function handleTag(tagId) {
    if (selectedTags.includes(tagId)) {
      setSelectedTags(
        selectedTags.filter((id) => id !== tagId)
      )
    } else {
      setSelectedTags([...selectedTags, tagId])
    }
  }

  function resetForm() {
    setForm({ ...emptyJob })
    setSelectedTags([])
    setEditingId(null)
    setShowForm(false)
    setError('')
  }

  function createJob() {
    resetForm()
    setMessage('')
    setShowForm(true)
  }

  async function editJob(id) {
    setError('')
    setMessage('')
    setSaving(true)

    try {
      const job = await get(`/api/jobs/${id}`)
      const tagData = await get(`/api/jobs/${id}/tags`)

      setForm({
        title: job.title,
        company: job.company || '',
        content: job.content,
        link: job.link || '',
        notes: job.notes || '',
        status: job.status || 'saved'
      })

      setSelectedTags(
        tagData.tags.map((tag) => tag.id)
      )

      setEditingId(id)
      setShowForm(true)

    } catch (err) {
      setError(err.message)

    } finally {
      setSaving(false)
    }
  }

  // A posting with tags always has a prep plan: create one (about 10 questions) if it is
  // missing, and regenerate it when the tags change. Returns text for the success message.
  async function syncPrepPlan(id, tagsChanged) {
    setPlanJobId(null)
    if (selectedTags.length === 0) {
      return ' Add tags to get a prep plan.'
    }
    try {
      let hasPlan = true
      try {
        await get(`/api/jobs/${id}/plan`)
      } catch (err) {
        if (err.status !== 404) throw err
        hasPlan = false
      }
      if (hasPlan && !tagsChanged) {
        return ''
      }
      const result = await post(`/api/jobs/${id}/plan`, hasPlan ? {} : { size: NEW_PLAN_SIZE })
      setPlanJobId(id)
      return ` Prep plan ${hasPlan ? 'updated' : 'ready'} with ${result.plan.items.length} questions.`
    } catch (err) {
      return ` The prep plan could not be built: ${err.message}`
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()

    setError('')
    setMessage('')

    if (!form.title.trim() || !form.content.trim()) {
      setError('Job title and description are required.')
      return
    }

    setSaving(true)

    let id = editingId

    try {
      if (id === null) {
        const result = await post('/api/jobs', form)
        id = result.job.id

        // Prevent duplicate creation if saving tags fails.
        setEditingId(id)

      } else {
        await put(`/api/jobs/${id}`, form)
      }

      const tagData = await get(`/api/jobs/${id}/tags`)
      const currentTags = tagData.tags.map((tag) => tag.id)
      const tagsChanged =
        selectedTags.length !== currentTags.length ||
        selectedTags.some((tagId) => !currentTags.includes(tagId))

      // Add newly selected tags.
      for (const tagId of selectedTags) {
        if (!currentTags.includes(tagId)) {
          await post(`/api/jobs/${id}/tags`, {
            tagId
          })
        }
      }

      // Remove tags that were unselected.
      for (const tagId of currentTags) {
        if (!selectedTags.includes(tagId)) {
          await del(`/api/jobs/${id}/tags/${tagId}`)
        }
      }

      // Build (or refresh) the prep plan now that the posting and its tags are saved
      const planMessage = await syncPrepPlan(id, tagsChanged)

      resetForm()
      setSearch('')
      setStatusFilter('all')
      setMessage(`Job posting saved successfully.${planMessage}`)

      await loadJobs()

    } catch (err) {
      setError(err.message)

    } finally {
      setSaving(false)
    }
  }

  async function deleteJob(id) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this job posting?'
    )

    if (!confirmed) {
      return
    }

    setError('')
    setMessage('')
    setSaving(true)

    try {
      await del(`/api/jobs/${id}`)
      await loadJobs()

      setMessage('Job posting deleted successfully.')

    } catch (err) {
      setError(err.message)

    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(job, newStatus) {
    setError('')
    setMessage('')
    setSaving(true)

    try {
      await put(`/api/jobs/${job.id}`, {
        title: job.title,
        company: job.company,
        content: job.content,
        link: job.link,
        notes: job.notes,
        status: newStatus
      })

      await loadJobs()
      setMessage('Job status updated successfully.')

    } catch (err) {
      setError(err.message)

    } finally {
      setSaving(false)
    }
  }

  const filteredJobs = jobs.filter((job) => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      job.title.toLowerCase().includes(searchText) ||
      (job.company || '').toLowerCase().includes(searchText)

    const matchesStatus =
      statusFilter === 'all' || job.status === statusFilter

    return matchesSearch && matchesStatus
  })

  function renderJobForm() {
    return (
      <form
        className="card form job-form"
        onSubmit={handleSubmit}
      >
        <h2>
          {editingId === null
            ? 'Add Job Posting'
            : 'Edit Job Posting'}
        </h2>

        {error && (
          <p className="status-error">{error}</p>
        )}

        <div className="job-form-grid">
          <label>
            Job Title / Role

            <input
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Software Engineer Intern"
              maxLength={255}
              required
              disabled={saving}
            />
          </label>

          <label>
            Company

            <input
              name="company"
              value={form.company}
              onChange={handleChange}
              placeholder="Company name"
              maxLength={255}
              disabled={saving}
            />
          </label>
        </div>

        <label>
          Job Description

          <textarea
            name="content"
            value={form.content}
            onChange={handleChange}
            placeholder="Paste the job description or requirements..."
            required
            disabled={saving}
          />
        </label>

        <label>
          Job Posting Link

          <input
            name="link"
            type="url"
            value={form.link}
            onChange={handleChange}
            placeholder="https://..."
            disabled={saving}
          />
        </label>

        <label>
          Notes

          <textarea
            name="notes"
            value={form.notes}
            onChange={handleChange}
            placeholder="Interview dates, preparation notes..."
            disabled={saving}
          />
        </label>

        <label>
          Application Status

          <select
            name="status"
            value={form.status}
            onChange={handleChange}
            disabled={saving}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>
        </label>

        <div className="skill-detection-header">
  <div>
    <h3>Skills and Topics</h3>

    <p className="muted">
      Detect skills from the job description or select them manually.
    </p>
  </div>

  <button
    type="button"
    className="button button-secondary"
    onClick={handleDetectSkills}
    disabled={saving || !form.content.trim()}
  >
    Detect skills
  </button>
</div>

{selectedTags.length > 0 && (
  <div className="detected-skills">
    <p className="muted">
      {selectedTags.length} skills selected
    </p>

    <div className="tag-list">
      {tags
        .filter((tag) => selectedTags.includes(tag.id))
        .map((tag) => (
          <button
            key={tag.id}
            type="button"
            className="selected-skill"
            onClick={() => handleTag(tag.id)}
            disabled={saving}
          >
            {tag.name} ×
          </button>
        ))}
    </div>
  </div>
)}

        <div className="job-tag-picker">
          {tags.map((tag) => (
            <label className="job-tag-option" key={tag.id}>
              <input
                type="checkbox"
                checked={selectedTags.includes(tag.id)}
                onChange={() => handleTag(tag.id)}
                disabled={saving}
              />

              {tag.name}
            </label>
          ))}
        </div>

        <div className="job-actions">
          <button
            type="submit"
            className="button"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Job'}
          </button>

          <button
            type="button"
            className="button job-secondary-button"
            onClick={() => {
              resetForm()
              loadJobs().catch((err) => setError(err.message))
            }}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </form>
    )
  }

  const editingJobVisible = filteredJobs.some(
    (job) => job.id === editingId
  )

  if (loading) {
    return <p>Loading job postings...</p>
  }

  return (
    <section>
      <PageHeader
        title="Job Postings"
        description="Save the roles you are applying for to tailor your prep."
      />

      {error && !showForm && (
        <p className="status-error">{error}</p>
      )}

      {message && (
        <p className="badge">
          {message}
          {planJobId !== null && (
            <>
              {' '}
              <Link to={`/plan?job=${planJobId}`}>View prep plan</Link>
            </>
          )}
        </p>
      )}

      <div className="job-summary">
        <div className="card">
          <span>Total Postings</span>
          <h2>{jobs.length}</h2>
        </div>

        <div className="card">
          <span>Applied</span>
          <h2>
            {jobs.filter((job) => job.status === 'applied').length}
          </h2>
        </div>

        <div className="card">
          <span>Interviewing</span>
          <h2>
            {jobs.filter((job) => job.status === 'interviewing').length}
          </h2>
        </div>

        <div className="card">
          <span>Accepted</span>
          <h2>
            {jobs.filter((job) => job.status === 'accepted').length}
          </h2>
        </div>
      </div>

      <div className="job-toolbar">
        <input
          type="text"
          placeholder="Search company or role..."
          aria-label="Search job postings"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={showForm || saving}
        />

        <select
          value={statusFilter}
          aria-label="Filter by job status"
          onChange={(e) => setStatusFilter(e.target.value)}
          disabled={showForm || saving}
        >
          <option value="all">All Statuses</option>

          {statuses.map((status) => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </select>

        <button
          className="button"
          onClick={createJob}
          disabled={showForm || saving}
        >
          + Add Job
        </button>
      </div>

      {showForm && (
        editingId === null || !editingJobVisible
      ) && renderJobForm()}

      {filteredJobs.length === 0 && !showForm && (
        <div className="card">
          <p className="muted">
            {jobs.length === 0
              ? 'No job postings saved yet.'
              : 'No matching job postings found.'}
          </p>
        </div>
      )}

      {filteredJobs.map((job) => (
        <div key={job.id}>
          {showForm && editingId === job.id ? (
            renderJobForm()
          ) : (
            <div className="card job-card">
              <div className="job-card-header">
                <div>
                  <h2>{job.title}</h2>

                  <p className="muted">
                    {job.company || 'Company not specified'}
                  </p>
                </div>

                <span className={`job-status job-status-${job.status}`}>
                  {job.status}
                </span>
              </div>

              <p className="job-description">
                {job.content}
              </p>

              {job.notes && (
                <div className="job-notes">
                  <strong>Notes:</strong>
                  <p>{job.notes}</p>
                </div>
              )}

              <div className="job-tags">
                {job.tags.map((tag) => (
                  <span key={tag} className="badge">
                    {tag}
                  </span>
                ))}
              </div>

              <p className="muted job-date">
                Added: {new Date(job.created_at).toLocaleDateString()}
              </p>

              <div className="job-actions">
                <button
                  className="button"
                  onClick={() => editJob(job.id)}
                  disabled={showForm || saving}
                >
                  Edit
                </button>

                <Link className="button" to={`/plan?job=${job.id}`}>
                  Prep plan
                </Link>

                <button
                  className="button job-delete-button"
                  onClick={() => deleteJob(job.id)}
                  disabled={showForm || saving}
                >
                  Delete
                </button>

                {job.link && /^https?:\/\//i.test(job.link) && (
                  <a
                    className="button job-secondary-button"
                    href={job.link}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View Posting
                  </a>
                )}

                <select
                  aria-label={`Status for ${job.title}`}
                  value={job.status}
                  onChange={(e) => changeStatus(job, e.target.value)}
                  disabled={showForm || saving}
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}

export default JobsPage
