type Db = { query(sql: string, params: unknown[]): Promise<{ rows: unknown[] }> };

/** SQL predicate on `threads t` for user param `user`, same rule as ThreadLifecycleStore.view: owner, any viewer of a shared thread, or a joined member. */
export const viewable = (user: string) =>
  `(t.owner_id=${user} OR t.visibility='shared' OR EXISTS (SELECT 1 FROM thread_members m WHERE m.thread_id=t.id AND m.user_id=${user} AND m.joined) OR EXISTS (SELECT 1 FROM org_resources r JOIN orgs o ON o.id=r.org_id AND o.deleted_at IS NULL JOIN org_members om ON om.org_id=r.org_id AND om.user_id=${user} WHERE r.resource_id=t.id AND r.type IN ('thread','captain') AND r.visibility='shared') AND NOT EXISTS (SELECT 1 FROM thread_members tm WHERE tm.thread_id=t.id AND tm.user_id=${user} AND tm.joined=false))`;

export async function canViewThread(db: Db, threadId: string, userId: string): Promise<boolean> {
  return (await db.query(`SELECT 1 FROM threads t WHERE t.id=$1 AND ${viewable('$2')}`, [threadId, userId])).rows.length > 0;
}
