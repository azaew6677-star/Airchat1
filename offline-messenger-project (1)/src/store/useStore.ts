import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { UserProfile, Chat, ChatMessage, Peer, CallSession, MessageStatus, Statistics, Language } from '../types';
import { StorageService } from '../services/storage';

interface AppState {
  // Authentication / Profile
  pinCode: string;
  isUnlocked: boolean;
  profile: UserProfile | null;
  language: Language;
  encryptionReady: boolean;
  
  // Contacts and Online states
  peers: Peer[];
  
  // Messaging
  chats: Chat[];
  activeChatId: string | null;
  messages: ChatMessage[]; // active chat messages
  
  // Calls
  activeCall: CallSession | null;
  incomingCall: CallSession | null;
  
  // UI States
  theme: 'dark' | 'light' | 'blue' | 'green' | 'pink' | 'orange';
  emojiSet: 'standard' | 'joy' | 'pastel' | 'monochrome';
  isProfileOpen: boolean;
  isSidebarOpen: boolean;
  isBackupSettingsOpen: boolean;
  
  // Subscription & Statistics
  subscriptionStartDate: number | null;
  isSubscribed: boolean;
  stats: Statistics;
  
  // Actions
  setPinCode: (pin: string) => void;
  unlockApp: () => void;
  lockApp: () => void;
  setProfile: (profile: UserProfile) => void;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: AppState['theme']) => void;
  setEmojiSet: (emoji: AppState['emojiSet']) => void;
  
  addPeer: (peer: Peer) => void;
  updatePeer: (id: string, data: Partial<Peer>) => void;
  removePeer: (id: string) => void;
  setPeers: (peers: Peer[]) => void;
  
  setChats: (chats: Chat[]) => void;
  addChat: (chat: Chat) => void;
  setActiveChat: (chatId: string | null) => void;
  setMessages: (messages: ChatMessage[]) => void;
  addMessage: (msg: ChatMessage) => void;
  updateMessage: (msgId: string, data: Partial<ChatMessage>) => void;
  deleteMessage: (msgId: string) => void;
  updateMessageStatus: (msgId: string, status: MessageStatus) => void;
  
  setActiveCall: (call: CallSession | null) => void;
  setIncomingCall: (call: CallSession | null) => void;
  toggleProfile: () => void;
  setSidebarOpen: (open: boolean) => void;
  
  togglePinChat: (chatId: string) => void;
  toggleMuteChat: (chatId: string) => void;
  toggleArchiveChat: (chatId: string) => void;
  setChatTyping: (chatId: string, typing: boolean) => void;
  
  updateStats: (diff: Partial<Statistics>) => void;
  setSubscription: (date: number | null) => void;
  activateSubscription: () => void;
  
  // Hydration
  hydrate: () => Promise<void>;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      pinCode: '',
      isUnlocked: false,
      profile: null,
      language: 'ru',
      peers: [],
      chats: [],
      activeChatId: null,
      messages: [],
      activeCall: null,
      incomingCall: null,
      theme: 'dark',
      emojiSet: 'standard',
      isProfileOpen: false,
      isSidebarOpen: true,
      isBackupSettingsOpen: false,
      subscriptionStartDate: Date.now(),
      isSubscribed: false,
      stats: {
        messagesSent: 0,
        messagesReceived: 0,
        callsMade: 0,
        filesShared: 0,
        dataTransferred: 0
      },
      encryptionReady: false,

      setPinCode: (pin) => set({ pinCode: pin }),
      unlockApp: () => set({ isUnlocked: true }),
      lockApp: () => set({ isUnlocked: false, pinCode: '' }),
      setProfile: (profile) => {
        set({ profile });
        StorageService.saveProfile(profile);
      },
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
      setEmojiSet: (emojiSet) => set({ emojiSet }),
      
      addPeer: (peer) => {
        const peers = get().peers;
        const exists = peers.find(p => p.id === peer.id);
        if (!exists) {
          set({ peers: [...peers, peer] });
          StorageService.savePeer(peer);
        }
      },
      updatePeer: (id, data) => {
        set(state => ({
          peers: state.peers.map(p => p.id === id ? { ...p, ...data } : p)
        }));
      },
      removePeer: (id) => {
        set(state => ({
          peers: state.peers.filter(p => p.id !== id)
        }));
      },
      setPeers: (peers) => set({ peers }),
      
      setChats: (chats) => set({ chats }),
      addChat: (chat) => {
        const chats = get().chats;
        if (!chats.find(c => c.id === chat.id)) {
          set({ chats: [...chats, chat] });
          StorageService.saveChat(chat);
        }
      },
      setActiveChat: (chatId) => {
        set({ activeChatId: chatId });
        if (chatId) {
          // Load messages from DB
          StorageService.getMessagesForChat(chatId).then((messages) => {
            set({ messages });
          });
          // Mark as read
          const chats = get().chats.map(c => 
            c.id === chatId ? { ...c, unreadCount: 0 } : c
          );
          set({ chats });
          StorageService.updateChatUnread(chatId, 0);
        } else {
          set({ messages: [] });
        }
      },
      setMessages: (messages) => set({ messages }),
      addMessage: (msg) => {
        const activeChatId = get().activeChatId;
        const profile = get().profile;
        
        // Add to current messages if active chat
        if (activeChatId === msg.chatId) {
          set((state) => ({ messages: [...state.messages, msg] }));
        }
        
        // Save to storage
        StorageService.saveMessage(msg);
        
        // Update chats list
        set((state) => {
          const chatExists = state.chats.some((c) => c.id === msg.chatId);
          let updatedChats = [...state.chats];
          
          if (!chatExists) {
            // Find peer
            const peerId = msg.senderId === profile?.id ? msg.chatId : msg.senderId;
            const peer = state.peers.find((p) => p.id === peerId);
            const newChat: Chat = {
              id: msg.chatId,
              isGroup: false,
              name: peer ? peer.name : 'Unknown User',
              avatar: peer ? peer.avatar : '👤',
              color: peer ? peer.color : 'bg-gray-500',
              lastMessage: msg,
              unreadCount: msg.senderId === profile?.id ? 0 : 1,
              typing: false,
              isMuted: false,
              isPinned: false,
              isArchived: false
            };
            updatedChats.push(newChat);
            StorageService.saveChat(newChat);
          } else {
            updatedChats = state.chats.map((c) => {
              if (c.id === msg.chatId) {
                const isFromMe = msg.senderId === profile?.id;
                return {
                  ...c,
                  lastMessage: msg,
                  unreadCount: isFromMe || activeChatId === msg.chatId 
                    ? c.unreadCount 
                    : c.unreadCount + 1,
                };
              }
              return c;
            });
          }
          
          return { chats: updatedChats };
        });
      },
      updateMessage: (msgId, data) => {
        set(state => ({
          messages: state.messages.map(m => m.id === msgId ? { ...m, ...data } : m)
        }));
      },
      deleteMessage: (msgId) => {
        set(state => ({
          messages: state.messages.filter(m => m.id !== msgId)
        }));
        StorageService.deleteMessage(msgId);
      },
      updateMessageStatus: (msgId, status) => {
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === msgId ? { ...m, status } : m
          ),
        }));
        StorageService.updateMessageStatus(msgId, status);
      },
      
      setActiveCall: (activeCall) => set({ activeCall }),
      setIncomingCall: (incomingCall) => set({ incomingCall }),
      toggleProfile: () => set((state) => ({ isProfileOpen: !state.isProfileOpen })),
      setSidebarOpen: (isSidebarOpen) => set({ isSidebarOpen }),

      togglePinChat: (chatId) => {
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === chatId ? { ...c, isPinned: !c.isPinned } : c
          ),
        }));
      },
      toggleMuteChat: (chatId) => {
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === chatId ? { ...c, isMuted: !c.isMuted } : c
          ),
        }));
      },
      toggleArchiveChat: (chatId) => {
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === chatId ? { ...c, isArchived: !c.isArchived } : c
          ),
        }));
      },
      setChatTyping: (chatId, typing) => {
        set(state => ({
          chats: state.chats.map(c => c.id === chatId ? { ...c, typing } : c)
        }));
      },

      updateStats: (diff) => {
        set((state) => ({
          stats: {
            ...state.stats,
            ...diff
          }
        }));
      },
      setSubscription: (date) => set({ subscriptionStartDate: date }),
      activateSubscription: () => set({ isSubscribed: true, subscriptionStartDate: Date.now() }),
      
      hydrate: async () => {
        try {
          const profile = await StorageService.getProfile();
          const chats = await StorageService.getAllChats();
          const peers = await StorageService.getAllPeers();
          
          if (profile) set({ profile });
          if (chats.length) set({ chats });
          if (peers.length) set({ peers });
        } catch (e) {
          console.error('Hydration failed:', e);
        }
      }
    }),
    {
      name: 'airchat-storage',
      partialize: (state) => ({
        pinCode: state.pinCode,
        profile: state.profile,
        language: state.language,
        theme: state.theme,
        emojiSet: state.emojiSet,
        subscriptionStartDate: state.subscriptionStartDate,
        isSubscribed: state.isSubscribed,
        stats: state.stats
      }),
    }
  )
);
