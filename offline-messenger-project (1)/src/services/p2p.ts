import { P2PMessage, UserProfile, ChatMessage, CallSession } from '../types';

type MessageHandler = (msg: P2PMessage) => void;

class P2PService {
  private channel: BroadcastChannel;
  private handlers: MessageHandler[] = [];
  private user: UserProfile | null = null;
  private pingInterval: number | null = null;

  constructor() {
    this.channel = new BroadcastChannel('airchat-mesh-v2');
    this.channel.onmessage = (event) => {
      const msg = event.data as P2PMessage;
      if (msg.senderId === this.user?.id) return;
      if (msg.targetId && msg.targetId !== this.user?.id) return;
      this.handlers.forEach(h => h(msg));
    };
  }

  setUser(user: UserProfile) {
    this.user = user;
  }

  onMessage(handler: MessageHandler) {
    this.handlers.push(handler);
    return () => {
      this.handlers = this.handlers.filter(h => h !== handler);
    };
  }

  private send(msg: Omit<P2PMessage, 'senderId' | 'timestamp'>) {
    if (!this.user) return;
    const full: P2PMessage = {
      ...msg,
      senderId: this.user.id,
      timestamp: Date.now(),
    };
    this.channel.postMessage(full);
  }

  // Discovery
  announce() {
    if (!this.user) return;
    this.send({
      type: 'discovery',
      payload: {
        name: this.user.name,
        avatar: this.user.avatar,
        status: this.user.status,
        color: this.user.color,
      },
    });
  }

  replyDiscovery(targetId: string) {
    if (!this.user) return;
    this.send({
      type: 'discovery-reply',
      targetId,
      payload: {
        name: this.user.name,
        avatar: this.user.avatar,
        status: this.user.status,
        color: this.user.color,
      },
    });
  }

  startDiscovery() {
    this.announce();
    this.pingInterval = window.setInterval(() => {
      this.send({ type: 'ping', payload: {} });
    }, 4000);
  }

  stopDiscovery() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  pong(targetId: string) {
    this.send({ type: 'pong', targetId, payload: {} });
  }

  // Chat
  sendChatMessage(msg: ChatMessage, targetId: string) {
    this.send({
      type: 'chat-message',
      targetId,
      payload: msg,
    });
  }

  sendDelivered(messageId: string, targetId: string) {
    this.send({
      type: 'message-delivered',
      targetId,
      payload: { messageId },
    });
  }

  sendRead(messageIds: string[], targetId: string) {
    this.send({
      type: 'message-read',
      targetId,
      payload: { messageIds },
    });
  }

  sendTyping(targetId: string) {
    this.send({ type: 'typing', targetId, payload: {} });
  }

  sendStopTyping(targetId: string) {
    this.send({ type: 'stop-typing', targetId, payload: {} });
  }

  // Calls
  sendCallOffer(call: CallSession, sdp?: RTCSessionDescriptionInit) {
    this.send({
      type: 'call-offer',
      targetId: call.receiverId,
      payload: { call, sdp },
    });
  }

  sendCallAnswer(callId: string, targetId: string, sdp?: RTCSessionDescriptionInit) {
    this.send({
      type: 'call-answer',
      targetId,
      payload: { callId, sdp },
    });
  }

  sendCallReject(callId: string, targetId: string) {
    this.send({
      type: 'call-reject',
      targetId,
      payload: { callId },
    });
  }

  sendCallEnd(callId: string, targetId: string) {
    this.send({
      type: 'call-end',
      targetId,
      payload: { callId },
    });
  }

  sendIceCandidate(callId: string, targetId: string, candidate: RTCIceCandidateInit) {
    this.send({
      type: 'call-ice-candidate',
      targetId,
      payload: { callId, candidate },
    });
  }

  // User update
  sendUserUpdate() {
    if (!this.user) return;
    this.send({
      type: 'user-update',
      payload: {
        name: this.user.name,
        avatar: this.user.avatar,
        status: this.user.status,
        color: this.user.color,
      },
    });
  }

  destroy() {
    this.stopDiscovery();
    this.channel.close();
  }
}

export const p2pService = new P2PService();
