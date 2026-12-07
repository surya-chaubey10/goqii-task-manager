import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const INITIAL_FORM = {
  title: '',
  description: '',
  status: 'todo',
  priority: 'medium',
  due_date: '',
  user_id: '',
};

export default function TaskFormModal({
  isOpen,
  initialTask,
  prefillData,
  isAdmin,
  users = [],
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setServerError('');

    if (initialTask) {
      setForm({
        title: initialTask.title || '',
        description: initialTask.description || '',
        status: initialTask.status || 'todo',
        priority: initialTask.priority || 'medium',
        due_date: initialTask.due_date || '',
        user_id: initialTask.user_id ? String(initialTask.user_id) : '',
      });
    } else if (prefillData) {
      setForm({
        ...INITIAL_FORM,
        ...prefillData,
        due_date: prefillData.due_date || '',
      });
    } else {
      setForm(INITIAL_FORM);
    }
  }, [isOpen, initialTask, prefillData]);

  if (!isOpen) return null;

  const validateClient = () => {
    const nextErrors = {};
    const trimmedTitle = form.title.trim();

    if (trimmedTitle.length < 2) {
      nextErrors.title = 'Title must be at least 2 characters.';
    } else if (trimmedTitle.length > 150) {
      nextErrors.title = 'Title cannot exceed 150 characters.';
    }

    if (!['todo', 'in-progress', 'done'].includes(form.status)) {
      nextErrors.status = 'Invalid status selected.';
    }

    if (!['low', 'medium', 'high'].includes(form.priority)) {
      nextErrors.priority = 'Invalid priority selected.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    if (!validateClient()) return;

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      status: form.status,
      priority: form.priority,
      due_date: form.due_date || null,
    };

    if (isAdmin && form.user_id) {
      payload.user_id = Number(form.user_id);
    }

    setSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      if (apiErrors) {
        const mapped = {};
        Object.entries(apiErrors).forEach(([field, msgs]) => {
          mapped[field] = Array.isArray(msgs) ? msgs[0] : msgs;
        });
        setErrors(mapped);
      } else {
        setServerError(err.response?.data?.message || 'Failed to save task.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="card modal-card">
        <div className="toolbar" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
            {initialTask ? 'Edit Task' : 'Create Task'}
          </h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {serverError && <div className="alert alert-error">{serverError}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="task-title">Title *</label>
            <input
              id="task-title"
              className="form-input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Optimize task search query"
              maxLength={150}
              required
            />
            {errors.title && <div className="field-error">{errors.title}</div>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="task-description">Description</label>
            <textarea
              id="task-description"
              className="form-textarea"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional implementation notes..."
            />
            {errors.description && <div className="field-error">{errors.description}</div>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="task-status">Status</label>
              <select
                id="task-status"
                className="form-select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="todo">Todo</option>
                <option value="in-progress">In Progress</option>
                <option value="done">Done</option>
              </select>
              {errors.status && <div className="field-error">{errors.status}</div>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="task-priority">Priority</label>
              <select
                id="task-priority"
                className="form-select"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              {errors.priority && <div className="field-error">{errors.priority}</div>}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="task-due-date">Due Date</label>
            <input
              id="task-due-date"
              type="date"
              className="form-input"
              value={form.due_date}
              onChange={(e) => setForm({ ...form, due_date: e.target.value })}
            />
            {errors.due_date && <div className="field-error">{errors.due_date}</div>}
          </div>

          {isAdmin && users.length > 0 && (
            <div className="form-group">
              <label className="form-label" htmlFor="task-owner">Assign Owner (Admin)</label>
              <select
                id="task-owner"
                className="form-select"
                value={form.user_id}
                onChange={(e) => setForm({ ...form, user_id: e.target.value })}
              >
                <option value="">Keep / Default to Self</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
              {errors.user_id && <div className="field-error">{errors.user_id}</div>}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : initialTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
