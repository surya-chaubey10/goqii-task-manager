import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [logMeta, setLogMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [logPage, setLogPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersRes, logsRes] = await Promise.all([
        apiClient.get('/admin/users'),
        apiClient.get('/admin/audit-logs', { params: { page: logPage, per_page: 10 } }),
      ]);
      setUsers(usersRes.data.data || []);
      setLogs(logsRes.data.data || []);
      setLogMeta(logsRes.data.meta || { current_page: 1, last_page: 1, total: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, [logPage]);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  return (
    <div className="app-shell">
      <Navbar />

      <main className="container">
        <div className="toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <ShieldCheck size={22} color="#6b21a8" />
            <div>
              <h1 style={{ margin: 0, fontSize: '1.45rem' }}>Admin Overview & Audit Trail</h1>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Per-user task distribution and security audit logs for admin overrides.
              </p>
            </div>
          </div>

          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchAdminData}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
            <span className="spinner" />
            <div style={{ marginTop: '0.5rem', color: 'var(--text-muted)' }}>Loading admin data...</div>
          </div>
        ) : (
          <>
            <section className="card" style={{ marginBottom: '1.25rem' }}>
              <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Task Counts by User</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Total</th>
                      <th>Todo</th>
                      <th>In Progress</th>
                      <th>Done</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td><strong>{u.name}</strong></td>
                        <td>{u.email}</td>
                        <td>
                          <span className={`badge ${u.role === 'admin' ? 'badge-admin' : 'badge-user'}`}>
                            {u.role}
                          </span>
                        </td>
                        <td><strong>{u.total_tasks}</strong></td>
                        <td>{u.todo_tasks}</td>
                        <td>{u.in_progress_tasks}</td>
                        <td>{u.done_tasks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Audit Logs ({logMeta.total})</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                          No audit entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td>{log.actor?.name || 'System'}</td>
                          <td><code>{log.action}</code></td>
                          <td>
                            {log.target_type}
                            {log.target_id ? ` #${log.target_id}` : ''}
                          </td>
                          <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                            {log.metadata && Object.keys(log.metadata).length > 0
                              ? JSON.stringify(log.metadata)
                              : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {logMeta.last_page > 1 && (
                <div className="pagination">
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Page {logMeta.current_page} of {logMeta.last_page}
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={logMeta.current_page <= 1}
                      onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={logMeta.current_page >= logMeta.last_page}
                      onClick={() => setLogPage((p) => p + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
