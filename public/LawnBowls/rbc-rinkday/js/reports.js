// What an admin can look back on: fairness, every change, and the data behind the downloads.
import { request } from './backend.js';

// Returns { played, tried }: what happened, and what these rules would have given. Empty rules mean the current ones.
export const loadFairness = (kind, { divisor = null, mostBonus = null, step = null } = {}) => request((db) => db.rpc('rbc_fairness_report', {
  kind: kind || null, divisor, most_bonus: mostBonus, step,
}));

export const loadChanges = (olderThan = null) => request((db) => db.rpc('rbc_change_log', { older_than: olderThan }));
export const loadAllSessions = () => request((db) => db.rpc('rbc_export_sessions'));
export const loadAllHistory = () => request((db) => db.rpc('rbc_export_history'));
