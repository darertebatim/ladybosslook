export type OneOnOneClientStatus = 'upcoming' | 'active' | 'completed';

export function isClientCompleted(status: string): boolean {
  return status === 'completed';
}

/** The status a client's private round moves to when the admin toggles it. */
export function nextClientStatus(status: string): OneOnOneClientStatus {
  return status === 'completed' ? 'active' : 'completed';
}

/** Active (still working) clients first, completed ones separated for their own group. */
export function partitionOneOnOneClients<T extends { status: string }>(clients: T[]) {
  const active: T[] = [];
  const completed: T[] = [];
  for (const client of clients) {
    (isClientCompleted(client.status) ? completed : active).push(client);
  }
  return { active, completed };
}
