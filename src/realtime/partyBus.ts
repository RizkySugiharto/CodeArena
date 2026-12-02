import { EventEmitter } from 'node:events';

export type PartyEventType =
  | 'ROOM_STATE_SYNC'
  | 'PLAYER_JOINED'
  | 'PLAYER_LEFT'
  | 'TEAM_UPDATED'
  | 'READY_UPDATED'
  | 'SETTINGS_UPDATED'
  | 'CHAT_MESSAGE'
  | 'MATCH_STARTED'
  | 'MATCH_FINISHED';

export interface PartyEventPayload {
  type: PartyEventType;
  code: string;
  timestamp: string;
  data: unknown;
  excludeUserId?: string;
}

class PartyRealtimeBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(500);
  }

  private channel(code: string) {
    return `party:${code.toUpperCase()}`;
  }

  publish(event: PartyEventPayload) {
    this.emitter.emit(this.channel(event.code), event);
  }

  subscribe(code: string, listener: (event: PartyEventPayload) => void): () => void {
    const ch = this.channel(code);
    this.emitter.on(ch, listener);
    return () => {
      this.emitter.off(ch, listener);
    };
  }
}

export const partyBus = new PartyRealtimeBus();
