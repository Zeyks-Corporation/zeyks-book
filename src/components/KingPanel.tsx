import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw, LogOut } from 'lucide-react';
import { cloud } from '../lib/firebase';
import { ALL_ROLES, ROLE_LABEL, type AppRole } from '../lib/roles';
import { Button, Callout } from './ui';
import { VisitorsPanel } from './VisitorsPanel';

interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: AppRole;
  is_staff: boolean;
  created_at: string;
}

/** The plan cell: choose, then save. Nothing changes until Save is pressed. */
const PlanCell: React.FC<{
  row: ProfileRow;
  onSave: (row: ProfileRow, role: AppRole) => Promise<void>;
}> = ({ row, onSave }) => {
  const [choice, setChoice] = useState<AppRole>(row.role);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setChoice(row.role); }, [row.role]);
  const save = async () => {
    setSaving(true);
    await onSave(row, choice);
    setSaving(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={`Plan for ${row.email}`} value={choice} disabled={saving}
        onChange={(event) => setChoice(event.target.value as AppRole)}
        className="min-h-[44px] rounded-[10px] border border-[var(--separator)] bg-[var(--bg)] px-3 text-base sm:text-[14px] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30">
        {ALL_ROLES.map((role) => <option key={role} value={role}>{role === 'user' ? 'View only' : ROLE_LABEL[role]}</option>)}
      </select>
      {choice !== row.role && <>
        <Button variant="primary" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        <Button variant="ghost" onClick={() => setChoice(row.role)} disabled={saving}>Cancel</Button>
      </>}
    </div>
  );
};

const SECTIONS = [
  { id: 'users', label: 'Users' }, { id: 'visitors', label: 'Visitors' }, { id: 'addresses', label: 'IP addresses' },
] as const;

/** Hidden staff panel: accounts and their plans, and who visits the site. */
export const KingPanel: React.FC<{
  currentPath: string;
  navigate: (to: string) => void;
  onSignOut: () => void;
}> = ({ navigate, onSignOut }) => {
  const [rows, setRows] = useState<ProfileRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [section, setSection] = useState<(typeof SECTIONS)[number]['id']>('users');
  const [reload, setReload] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSaved(null);
    try {
      const { data, error: loadError } = await cloud.from('profiles')
        .select('id, email, full_name, role, is_staff, created_at')
        .is('archived_at', null)
        .order('created_at', { ascending: true });
      if (loadError) throw new Error(loadError.message);
      setRows((data ?? []) as ProfileRow[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load users.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const changePlan = useCallback(async (row: ProfileRow, role: AppRole) => {
    setError(null);
    setSaved(null);
    const { error: saveError } = await cloud.rpc('set_user_role', { p_user_id: row.id, p_role: role });
    if (saveError) { setError(`${row.email}: ${saveError.message}`); return; }
    setRows((now) => now?.map((item) => (item.id === row.id ? { ...item, role } : item)) ?? now);
    setSaved(`${row.email} is now ${role === 'user' ? 'view only' : `on ${ROLE_LABEL[role]}`}.`);
  }, []);

  const wanted = search.trim().toLowerCase();
  const shown = rows?.filter((row) => !wanted || `${row.email} ${row.full_name}`.toLowerCase().includes(wanted));

  return (
    <div className="min-h-screen">
      <header className="h-14 border-b border-[var(--separator)] bg-white/90 backdrop-blur-md sticky top-0 z-20 flex items-center gap-3 px-4">
        <ShieldCheck size={18} className="text-[var(--accent)]" aria-hidden="true" />
        <h1 className="text-[17px] font-semibold text-[var(--label)] grow">Admin panel</h1>
        <button type="button" onClick={() => { void load(); setReload((now) => now + 1); }} disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] px-3 py-1.5 text-[13px]">
          <RefreshCw size={13} aria-hidden="true" /> Refresh
        </button>
        <button type="button" onClick={onSignOut}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--separator)] px-3 py-1.5 text-[13px]">
          <LogOut size={13} aria-hidden="true" /> Sign out
        </button>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-8 sm:px-6">
        <nav aria-label="Admin sections" className="mb-6 flex gap-2 overflow-x-auto">
          {SECTIONS.map(({ id, label }) => (
            <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}
              className={`min-h-[44px] shrink-0 rounded-full border px-4 text-[14px] font-medium ${section === id ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--separator)] bg-white/90 text-[var(--label-secondary)] hover:text-[var(--label)]'}`}>
              {label}
            </button>
          ))}
        </nav>
        {section !== 'users' && <VisitorsPanel key={reload} show={section} />}
        {section === 'users' && <>
        <div className="bg-white/90 border border-[var(--separator)] rounded-[14px] p-6">
          <h2 className="text-[22px] font-bold text-[var(--label)]">Users</h2>
          <p className="mt-2 text-[14px] text-[var(--label-secondary)]">
            Customers sign in with Google. New accounts are view only until you give them Plus or Premium. They see a change when they refresh the page, and their books are kept either way. Staff access can only be given in Firebase.
          </p>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            aria-label="Search users" placeholder="Search by email or name"
            className="mt-4 min-h-[44px] w-full max-w-sm rounded-[10px] border border-[var(--separator)] bg-[var(--bg)] px-3 text-base sm:text-[14px] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30" />
        </div>
        {error && <div className="mt-6"><Callout tone="error">{error}</Callout></div>}
        {saved && <div className="mt-6" role="status"><Callout tone="info">{saved}</Callout></div>}
        <div className="mt-6 bg-white/90 border border-[var(--separator)] rounded-[14px] overflow-x-auto">
          <table className="w-full text-[14px] min-w-[760px]">
            <thead><tr className="text-left text-[12px] uppercase text-[var(--label-tertiary)] border-b border-[var(--separator)]">
              <th className="px-4 py-3">Email</th><th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Joined</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Staff</th>
            </tr></thead>
            <tbody>
              {rows === null && <tr><td colSpan={5} className="px-4 py-6 text-center">Loading…</td></tr>}
              {shown?.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center">{wanted ? 'No user matches that search.' : 'No profiles yet.'}</td></tr>}
              {shown?.map((row) => <tr key={row.id} className="border-b border-[var(--separator)] last:border-0">
                <td className="px-4 py-3 font-medium">{row.email}</td>
                <td className="px-4 py-3">{row.full_name || '—'}</td>
                <td className="px-4 py-3">{new Date(row.created_at).toLocaleDateString()}</td>
                <td className="px-4 py-3"><PlanCell row={row} onSave={changePlan} /></td>
                <td className="px-4 py-3">{row.is_staff ? 'Yes' : 'No'}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        </>}
        <div className="mt-8 flex justify-center"><Button variant="secondary" onClick={() => navigate('/dashboard')}>Open books</Button></div>
      </main>
    </div>
  );
};
