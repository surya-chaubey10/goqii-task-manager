import { useCallback, useEffect, useState } from 'react';
import { Calendar, Edit2, Plus, RefreshCw, Sparkles, Trash2, User as UserIcon } from 'lucide-react';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import TaskFormModal from '../components/TaskFormModal';

export default function TasksPage() {
  const { isAdmin } = useAuth();

  const [tasks, setTasks] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, per_page: 6, total: 0, last_page: 1 });
  const [summary, setSummary] = useState({ todo: 0, 'in-progress': 0, done: 0 });
  const [users, setUsers] = useState([]);

  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [aiPrefill, setAiPrefill] = useState(null);

  // Task 7 Bonus: Gemini AI Smart Assist state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isAdmin) return;
    apiClient
      .get('/admin/users')
      .then((res) => setUsers(res.data.data || []))
      .catch(() => setUsers([]));
  }, [isAdmin]);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = {
        page,
        per_page: 6,
      };
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (isAdmin && ownerFilter) params.user_id = ownerFilter;
      if (debouncedSearch) params.search = debouncedSearch;

      const res = await apiClient.get('/tasks', { params });
      setTasks(res.data.data || []);
      setMeta(res.data.meta || { current_page: 1, per_page: 6, total: 0, last_page: 1 });
      setSummary(res.data.summary || { todo: 0, 'in-progress': 0, done: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load tasks. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, priorityFilter, ownerFilter, debouncedSearch, isAdmin]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleCreateOrEdit = async (payload) => {
    if (editingTask) {
      await apiClient.put(`/tasks/${editingTask.id}`, payload);
    } else {
      await apiClient.post('/tasks', payload);
    }
    await fetchTasks();
  };

  const handleQuickStatusChange = async (taskId, nextStatus) => {
    setUpdatingId(taskId);
    setError('');
    try {
      await apiClient.put(`/tasks/${taskId}`, { status: nextStatus });
      await fetchTasks();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update task status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    setUpdatingId(task.id);
    setError('');
    try {
      await apiClient.delete(`/tasks/${task.id}`);
      await fetchTasks();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete task.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAiAssist = async (e) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await apiClient.post('/ai/assist-task', {
        prompt: aiPrompt.trim(),
        mode: 'parse',
      });
      setEditingTask(null);
      setAiPrefill(res.data.data);
      setModalOpen(true);
      setAiPrompt('');
    } catch (err) {
      setAiError(err.response?.data?.message || 'AI Assistant could not process prompt.');
    } finally {
      setAiLoading(false);
    }
  };

  const totalScopeCount = summary.todo + summary['in-progress'] + summary.done;

  return (
    <div className="app-shell">
      <Navbar />

      <main className="container">
        <div className="toolbar">
          <div>
            <h1 style={{ margin: 0, fontSize: '1.45rem' }}>
              {isAdmin ? 'All Team Tasks (Admin)' : 'My Tasks'}
            </h1>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {isAdmin
                ? 'Viewing and managing tasks across all registered users.'
                : 'Create, filter, and track your personal tasks.'}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingTask(null);
              setAiPrefill(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} />
            New Task
          </button>
        </div>

        {/* Summary KPI Cards */}
        <section className="stats-grid">
          <div className="card stat-card">
            <div className="stat-label">Total Tasks</div>
            <div className="stat-value">{totalScopeCount}</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Todo</div>
            <div className="stat-value" style={{ color: '#475569' }}>{summary.todo}</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">In Progress</div>
            <div className="stat-value" style={{ color: 'var(--primary)' }}>{summary['in-progress']}</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Done</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{summary.done}</div>
          </div>
        </section>

        {/* Task 7 Bonus: Gemini Natural-Language Task Assistant */}
        <section className="card" style={{ marginBottom: '1rem', background: '#f8fafc' }}>
          <form onSubmit={handleAiAssist} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Sparkles size={18} color="#2563eb" />
            <input
              className="form-input"
              style={{ flex: 1, minWidth: '240px' }}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='AI Smart Create (Bonus): e.g. "Prepare MySQL EXPLAIN report by tomorrow high priority"'
            />
            <button type="submit" className="btn btn-secondary" disabled={aiLoading || !aiPrompt.trim()}>
              {aiLoading ? 'Parsing...' : 'AI Draft Task'}
            </button>
          </form>
          {aiError && <div className="field-error" style={{ marginTop: '0.4rem' }}>{aiError}</div>}
        </section>

        {/* Filter & Search Toolbar */}
        <section className="card" style={{ marginBottom: '1rem' }}>
          <div className="filters-row">
            <input
              className="form-input"
              style={{ flex: 1, minWidth: '200px' }}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title or description..."
            />

            <select
              aria-label="Filter by status"
              className="form-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="todo">Todo</option>
              <option value="in-progress">In Progress</option>
              <option value="done">Done</option>
            </select>

            <select
              aria-label="Filter by priority"
              className="form-select"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            {isAdmin && (
              <select
                aria-label="Filter by owner"
                className="form-select"
                value={ownerFilter}
                onChange={(e) => {
                  setOwnerFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Owners</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setStatusFilter('');
                setPriorityFilter('');
                setOwnerFilter('');
                setSearchInput('');
                setDebouncedSearch('');
                setPage(1);
              }}
            >
              Reset
            </button>
          </div>
        </section>

        {/* Error State */}
        {error && (
          <div className="alert alert-error">
            <span>{error}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={fetchTasks}>
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem' }}>
            <span className="spinner" />
            <div style={{ marginTop: '0.6rem', color: 'var(--text-muted)' }}>Loading tasks...</div>
          </div>
        ) : tasks.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
            No tasks match your current filters. Click <strong>New Task</strong> to create one.
          </div>
        ) : (
          <div className="task-list">
            {tasks.map((task) => (
              <article key={task.id} className="card task-item">
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: '1.03rem' }}>{task.title}</h3>
                    <span className={`badge badge-priority-${task.priority}`}>{task.priority}</span>
                  </div>

                  {task.description && (
                    <p style={{ margin: '0.35rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                      {task.description}
                    </p>
                  )}

                  <div className="task-meta">
                    {task.due_date && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Calendar size={13} /> Due: {task.due_date}
                      </span>
                    )}
                    {isAdmin && task.owner && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <UserIcon size={13} /> Owner: {task.owner.name}
                      </span>
                    )}
                  </div>
                </div>

                <div className="task-actions">
                  <select
                    aria-label={`Change status for ${task.title}`}
                    className="form-select"
                    style={{ width: 'auto' }}
                    value={task.status}
                    disabled={updatingId === task.id}
                    onChange={(e) => handleQuickStatusChange(task.id, e.target.value)}
                  >
                    <option value="todo">Todo</option>
                    <option value="in-progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={updatingId === task.id}
                    onClick={() => {
                      setEditingTask(task);
                      setAiPrefill(null);
                      setModalOpen(true);
                    }}
                  >
                    <Edit2 size={14} /> Edit
                  </button>

                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={updatingId === task.id}
                    onClick={() => handleDelete(task)}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Pagination */}
        {!loading && meta.last_page > 1 && (
          <div className="pagination">
            <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Page {meta.current_page} of {meta.last_page} ({meta.total} total tasks)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={meta.current_page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={meta.current_page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </main>

      <TaskFormModal
        isOpen={modalOpen}
        initialTask={editingTask}
        prefillData={aiPrefill}
        isAdmin={isAdmin}
        users={users}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
          setAiPrefill(null);
        }}
        onSubmit={handleCreateOrEdit}
      />
    </div>
  );
}
