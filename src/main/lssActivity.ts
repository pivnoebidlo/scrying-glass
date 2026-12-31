import type { CombatCommand, LoggedCommand, HealthResult, RoomActivityView, RoomEvent, RoomMember, RoomView } from '../shared/lssRoom';

// Keep history in the main process so closing the Characters tab does not lose it.
export class RoomActivity {
  private events: RoomEvent[] = [];
  private roster = new Map<string, RoomActivityView['roster'][number]>();
  private interrupted = false;
  private online = false;
  private stale = new Set<string>();

  get view(): RoomActivityView {
    return { roster: [...this.roster.values()], events: this.events };
  }

  private add(event: RoomEvent) {
    this.events = [event, ...this.events.slice(0, 99)];
  }

  status(status: RoomView['status'], at = Date.now()) {
    if (status === 'retry' && !this.interrupted) {
      this.interrupted = true;
      this.add({ kind: 'interrupted', at });
    }
    if (status === 'live' && (!this.online || this.interrupted)) {
      this.add({ kind: this.online ? 'restored' : 'online', at });
      this.online = true;
      this.interrupted = false;
    }
  }

  // Only actual SSE snapshots advance the receipt time, never roster refreshes,
  // heartbeats, local permission changes or command receipts.
  update(members: RoomMember[], snapshotId?: string, at = Date.now()) {
    const next = new Map<string, RoomActivityView['roster'][number]>();
    for (const { id, name, freshness } of members) {
      const previous = this.roster.get(id);
      if (!previous && this.online && !this.interrupted) this.add({ kind: 'joined', name, at });
      let received = previous?.received;
      if (id === snapshotId) {
        if (freshness === 'current') {
          received = at;
          if (this.stale.delete(id)) this.add({ kind: 'fresh', name, at });
        } else if (received != null && !this.stale.has(id)) {
          this.stale.add(id);
          this.add({ kind: 'stale', name, at });
        }
      }
      next.set(id, { id, name, received });
    }
    for (const [id, { name }] of this.roster) {
      if (!next.has(id)) {
        this.stale.delete(id);
        this.add({ kind: 'left', name, at });
      }
    }
    this.roster = next;
  }

  command(member: RoomMember, command: CombatCommand, result: HealthResult, at = Date.now()) {
    const entry = describeCommand(member, command);
    this.add({ kind: 'command', member: member.id, name: member.name, command: entry, result, at });
  }
}

// Only keep the fields used for display, never arbitrary properties sent over IPC.
function describeCommand(member: RoomMember, command: CombatCommand): LoggedCommand {
  if (typeof command === 'number') return command;
  const { type } = command;
  switch (type) {
    case 'hp.current.reset': return { type };
    case 'hp.temp.set': return { type, amount: command.amount };
    case 'condition.add':
    case 'condition.remove': return { type, condition: command.condition };
    case 'exhaustion.adjust': return { type, delta: command.delta };
    case 'spell.charge.spend':
      return { type, spell: member.details?.charges?.find(r => r.id === command.spellId)?.name ?? '' };
    case 'resource.current.adjust':
    case 'resource.current.reset': {
      const resource = member.details?.resources.find(r => r.id === command.resourceId)?.name ?? '';
      return type === 'resource.current.adjust' ? { type, resource, delta: command.delta } : { type, resource };
    }
  }
}
