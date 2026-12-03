import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { InputField } from '../components/ui/InputField';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { useAuth } from '../context/AuthContext';
import { registrationApi, storage } from '../services/registrationApi';
import { ModerationAuditLog, ModerationIncident, safeConnectApi } from '../services/safeConnectApi';

const ADMIN_TOKEN_KEY = 'sf_admin_token';

export const AdminModerationPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout, refreshUser } = useAuth();
  const [adminToken, setAdminToken] = useState<string>(() => localStorage.getItem(ADMIN_TOKEN_KEY) || storage.getAuthToken() || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [incidents, setIncidents] = useState<ModerationIncident[]>([]);
  const [auditLogs, setAuditLogs] = useState<ModerationAuditLog[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async (token: string) => {
    setLoading(true);
    setAuthError(null);
    try {
      const [incRes, logRes] = await Promise.all([
        safeConnectApi.getAdminIncidents(token),
        safeConnectApi.getAdminAuditLogs(token),
      ]);
      setIncidents(incRes.incidents);
      setAuditLogs(logRes.logs);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setAuthError(err instanceof Error ? err.message : 'Admin authorization required.');
      if (status === 401 || status === 403) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        setAdminToken('');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'SafeConnect Admin Moderation — SkillForge AI';
    loadData(adminToken);
  }, [adminToken, loadData]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await registrationApi.login(email, password, 'ADMIN');
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      storage.setAuthToken(res.token);
      setAdminToken(res.token);
      setPassword('');
      await refreshUser();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    }
  };

  const handleDecision = async (incidentId: string, decision: 'APPROVE_RELEASE' | 'KEEP_BLOCKED') => {
    try {
      await safeConnectApi.decideIncident(
        adminToken,
        incidentId,
        decision,
        decision === 'APPROVE_RELEASE' ? 'Moderator approved & released to recipient inbox.' : 'Moderator confirmed block.'
      );
      await loadData(adminToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="relative min-h-screen bg-background text-on-background font-body antialiased">
      <NeuralBackground />
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <header className="rounded-lg bg-surface/90 border border-outline-variant p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-cyan text-[24px]">admin_panel_settings</span>
              <h1 className="font-headline text-headline-md text-on-surface">SafeConnect Moderation Queue</h1>
              <Badge variant="primary" dot>
                Authorized Moderators Only
              </Badge>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Private message evidence is restricted to authorized moderators. All views and decisions are audit-logged.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/messaging">
              <Button variant="secondary" icon="chat">
                Back to Messaging
              </Button>
            </Link>
            <Button
              variant="tertiary"
              icon="logout"
              onClick={async () => {
                await logout();
                setAdminToken('');
                navigate('/admin/login', { replace: true });
              }}
            >
              Sign Out
            </Button>
          </div>
        </header>

        {authError && (
          <div className="rounded-md bg-error-container border border-error px-4 py-3 text-on-error-container font-body text-body-sm">
            {authError}
          </div>
        )}

        {!adminToken && authError ? (
          <Card variant="elevated" className="max-w-md mx-auto space-y-4">
            <h2 className="font-headline text-headline-md text-on-surface">Moderator Sign In</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Sign in with an authorized administrator account to review held messages, quarantined files, and appeals.
            </p>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <InputField
                label="Moderator Email"
                type="email"
                icon="mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <InputField
                label="Password"
                type="password"
                icon="lock"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter moderator password"
                required
              />
              <Button type="submit" variant="primary" icon="login" className="w-full">
                Sign In to Moderation Queue
              </Button>
            </form>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Moderation Incidents ({incidents.length})
                </h2>
                <Button variant="tertiary" icon="refresh" onClick={() => loadData(adminToken)} disabled={loading}>
                  Refresh
                </Button>
              </div>

              {incidents.length === 0 ? (
                <Card variant="elevated">
                  <p className="font-body text-body-md text-on-surface-variant">No moderation incidents queued.</p>
                </Card>
              ) : (
                incidents.map((inc) => (
                  <Card key={inc.id} variant="elevated" className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Badge variant={inc.severity === 'CRITICAL' || inc.severity === 'HIGH' ? 'error' : 'warning'}>
                          {inc.severity}
                        </Badge>
                        <Badge variant="neutral">{inc.category}</Badge>
                        <Badge
                          variant={
                            inc.status === 'RELEASED'
                              ? 'success'
                              : inc.status === 'CONFIRMED_BLOCK'
                              ? 'error'
                              : 'primary'
                          }
                        >
                          {inc.status}
                        </Badge>
                      </div>
                      <span className="font-mono text-label-sm text-on-surface-variant">
                        {new Date(inc.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="rounded bg-surface-container-low border border-outline-variant p-3 font-body text-body-sm text-on-surface">
                      {inc.evidence_preview}
                    </div>

                    {inc.appeal_note && (
                      <div className="rounded bg-primary-container/40 border border-electric-violet/40 p-3 font-body text-body-sm text-on-primary-container">
                        <strong>Student Appeal:</strong> {inc.appeal_note}
                      </div>
                    )}

                    {(inc.status === 'OPEN' || inc.status === 'APPEALED') && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          variant="primary"
                          icon="check_circle"
                          onClick={() => handleDecision(inc.id, 'APPROVE_RELEASE')}
                        >
                          Approve & Release Message
                        </Button>
                        <Button
                          variant="secondary"
                          icon="block"
                          onClick={() => handleDecision(inc.id, 'KEEP_BLOCKED')}
                        >
                          Keep Blocked
                        </Button>
                      </div>
                    )}
                  </Card>
                ))
              )}
            </section>

            <section className="lg:col-span-5 space-y-4">
              <h2 className="font-headline text-title-lg text-on-surface">Moderator Audit Log</h2>
              <Card variant="elevated" className="space-y-3 max-h-[600px] overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="pb-3 border-b border-outline-variant last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-label-sm text-cyan">{log.action}</span>
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        {new Date(log.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">{log.details}</p>
                  </div>
                ))}
              </Card>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
