
import { useState, useEffect } from 'react'
import { get, post, put, del } from '../api/client.js'
import PageHeader from '../components/PageHeader.jsx'

const emptyQuestion = {
  question_text: '',
  answer_text: '',
  answer_data: '',
  explanation: '',
  difficulty: 'easy',
  question_type: 'SHORT_ANSWER'
}

const difficulties = [
  'intro',
  'easy',
  'medium',
  'hard',
  'expert'
]

const questionTypes = [
  'MCQ_SINGLE',
  'MCQ_MULTI',
  'SHORT_ANSWER',
  'FLASHCARD',
  'TRUE_FALSE',
  'FIND_THE_BUG',
  'CODE_OUTPUT'
]

function AdminPage() {
  const [isAdmin, setIsAdmin] = useState(false)
  const [questions, setQuestions] = useState([])
  const [tags, setTags] = useState([])
  const [selectedTags, setSelectedTags] = useState([])
  const [originalTags, setOriginalTags] = useState([])
  const [form, setForm] = useState({ ...emptyQuestion })
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  async function loadQuestions(currentPage, searchText) {
    const data = await get(
      `/api/questions?page=${currentPage}&search=${encodeURIComponent(searchText)}`
    )

    setQuestions(data.questions)
    setTotalPages(data.totalPages)
  }

  useEffect(() => {
    async function loadAdmin() {
      try {
        const data = await get('/api/me')

        if (data.user?.role !== 'admin') {
          setError('Administrator access required.')
          return
        }

        const tagData = await get('/api/tags')
        setTags(tagData.tags)
        setIsAdmin(true)

      } catch (err) {
        setError(err.message)

      } finally {
        setLoading(false)
      }
    }

    loadAdmin()
  }, [])

  useEffect(() => {
    let active = true

    async function refreshQuestions() {
      if (!isAdmin) {
        return
      }

      try {
        const data = await get(
          `/api/questions?page=${page}&search=${encodeURIComponent(search)}`
        )

        if (active) {
          setQuestions(data.questions)
          setTotalPages(data.totalPages)
        }

      } catch (err) {
        if (active) {
          setError(err.message)
        }
      }
    }

    refreshQuestions()

    return () => {
      active = false
    }
  }, [isAdmin, page, search])

  function handleChange(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    })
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
    setForm({ ...emptyQuestion })
    setEditingId(null)
    setSelectedTags([])
    setOriginalTags([])
    setShowForm(false)
    setError('')
  }

  function createQuestion() {
    resetForm()
    setMessage('')
    setShowForm(true)
  }

  async function editQuestion(id) {
    setError('')
    setMessage('')
    setSaving(true)

    try {
      const data = await get(`/api/questions/${id}`)
      const question = data.question

      setForm({
        question_text: question.question_text,
        answer_text: question.answer_text || '',
        answer_data: question.answer_data
          ? JSON.stringify(question.answer_data, null, 2)
          : '',
        explanation: question.explanation || '',
        difficulty: question.difficulty || 'easy',
        question_type: question.question_type || 'SHORT_ANSWER'
      })

      const tagIds = data.tags.map((tag) => tag.id)

      setSelectedTags(tagIds)
      setOriginalTags(tagIds)
      setEditingId(id)
      setShowForm(true)

    } catch (err) {
      setError(err.message)

    } finally {
      setSaving(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()

    setError('')
    setMessage('')
    setSaving(true)

    let id = editingId

    try {
      let answerData = null

      if (form.answer_data.trim()) {
        try {
          answerData = JSON.parse(form.answer_data)
        } catch {
          throw new Error('Answer data must be valid JSON.')
        }
      }

      const payload = {
        ...form,
        answer_data: answerData
      }

      if (id === null) {
        const result = await post('/api/questions', payload)
        id = result.question.id

      } else {
        await put(`/api/questions/${id}`, payload)
      }

      for (const tagId of selectedTags) {
        if (!originalTags.includes(tagId)) {
          await post(`/api/questions/${id}/tags`, {
            tagId
          })
        }
      }

      for (const tagId of originalTags) {
        if (!selectedTags.includes(tagId)) {
          await del(`/api/questions/${id}/tags/${tagId}`)
        }
      }

      resetForm()
      setMessage('Question saved successfully.')

      await loadQuestions(page, search)

    } catch (err) {
      setError(err.message)

      if (id !== null) {
        try {
          const data = await get(`/api/questions/${id}`)

          setOriginalTags(
            data.tags.map((tag) => tag.id)
          )

          // Keep the saved question accessible if tag saving failed.
          if (editingId === null) {
            setEditingId(id)
            setSearch(data.question.question_text)
            setPage(1)
          }

        } catch {
          // Keep the current form so the user can retry.
        }
      }

    } finally {
      setSaving(false)
    }
  }

  async function deleteQuestion(id) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this question?'
    )

    if (!confirmed) {
      return
    }

    setError('')
    setMessage('')
    setSaving(true)

    try {
      await del(`/api/questions/${id}`)

      if (editingId === id) {
        resetForm()
      }

      setMessage('Question deleted successfully.')

      if (questions.length === 1 && page > 1) {
        setPage(page - 1)
      } else {
        await loadQuestions(page, search)
      }

    } catch (err) {
      setError(err.message)

    } finally {
      setSaving(false)
    }
  }

  // Reuse the same form for creating and editing questions.
  function renderQuestionForm() {
    return (
      <form
        className="card form admin-question-form"
        onSubmit={handleSubmit}
      >
        <h2>
          {editingId !== null
            ? `Editing Question ${editingId}`
            : 'Create Question'}
        </h2>

        {error && (
          <p className="status-error">{error}</p>
        )}

        <label>
          Question

          <textarea
            name="question_text"
            value={form.question_text}
            onChange={handleChange}
            required
            disabled={saving}
          />
        </label>

        <label>
          Answer

          <textarea
            name="answer_text"
            value={form.answer_text}
            onChange={handleChange}
            disabled={saving}
          />
        </label>

        <label>
          Explanation

          <textarea
            name="explanation"
            value={form.explanation}
            onChange={handleChange}
            disabled={saving}
          />
        </label>

        <div className="admin-form-grid">
          <label>
            Difficulty

            <select
              name="difficulty"
              value={form.difficulty}
              onChange={handleChange}
              disabled={saving}
            >
              {difficulties.map((difficulty) => (
                <option
                  key={difficulty}
                  value={difficulty}
                >
                  {difficulty}
                </option>
              ))}
            </select>
          </label>

          <label>
            Question Type

            <select
              name="question_type"
              value={form.question_type}
              onChange={handleChange}
              disabled={saving}
            >
              {questionTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label>
          Structured Answer (optional JSON)

          <textarea
            name="answer_data"
            value={form.answer_data}
            onChange={handleChange}
            placeholder="For structured question formats"
            disabled={saving}
          />
        </label>

        <h3>Tags</h3>

        <div className="tag-picker">
          {tags.map((tag) => (
            <label className="tag-option" key={tag.id}>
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

        <div className="admin-actions">
          <button
            className="button"
            type="submit"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Question'}
          </button>

          <button
            className="button secondary-button"
            type="button"
            onClick={resetForm}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </form>
    )
  }

  if (loading) {
    return <p>Loading admin page...</p>
  }

  if (!isAdmin) {
    return (
      <section>
        <PageHeader
          title="Admin"
          description="Manage interview questions."
        />

        <p className="status-error">{error}</p>
      </section>
    )
  }

  return (
    <section>
      <PageHeader
        title="Admin"
        description="Create, edit and delete interview questions."
      />

      {error && !showForm && (
        <p className="status-error">{error}</p>
      )}

      {message && (
        <p className="badge">{message}</p>
      )}

      <div className="admin-toolbar">
        <input
          type="text"
          placeholder="Search questions..."
          aria-label="Search questions"
          value={search}
          disabled={showForm || saving}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />

        <button
          className="button"
          onClick={createQuestion}
          disabled={showForm || saving}
        >
          + Add Question
        </button>
      </div>

      {/* Creation form appears at the top. */}
      {showForm && editingId === null && (
        renderQuestionForm()
      )}

      {questions.length === 0 && (
        <p>No questions found.</p>
      )}

      {questions.map((question) => (
        <div key={question.id}>

          {/* Editing form replaces the selected card. */}
          {showForm && editingId === question.id ? (
            renderQuestionForm()
          ) : (
            <div className="card">
              <h3>Question {question.id}</h3>

              <p>{question.question_text}</p>

              <p className="muted">
                {question.difficulty} | {question.question_type}
              </p>

              <div className="question-tags">
                {question.tags.map((tag) => (
                  <span className="badge" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>

              <div className="admin-actions">
                <button
                  className="button"
                  onClick={() => editQuestion(question.id)}
                  disabled={showForm || saving}
                >
                  Edit
                </button>

                <button
                  className="button delete-button"
                  onClick={() => deleteQuestion(question.id)}
                  disabled={showForm || saving}
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      ))}

      <div className="admin-pagination">
        <button
          className="button"
          disabled={page <= 1 || showForm || saving}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>

        <span>
          Page {page} of {Math.max(totalPages, 1)}
        </span>

        <button
          className="button"
          disabled={
            page >= totalPages || showForm || saving
          }
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </section>
  )
}

export default AdminPage
