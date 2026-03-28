import { Chat, ChatMessage, Peer, UserProfile, MessageStatus } from '../types';

const DB_NAME = 'airchat-db';
const DB_VERSION = 1;

let db: IDBDatabase | null = null;

async function getDB(): Promise<IDBDatabase> {
  if (db) return db;
  
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };
    
    request.onupgradeneeded = (event) => {
      const database = (event.target as IDBOpenDBRequest).result;
      
      // Messages store
      if (!database.objectStoreNames.contains('messages')) {
        const msgStore = database.createObjectStore('messages', { keyPath: 'id' });
        msgStore.createIndex('chatId', 'chatId', { unique: false });
        msgStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      
      // Chats store
      if (!database.objectStoreNames.contains('chats')) {
        database.createObjectStore('chats', { keyPath: 'id' });
      }
      
      // Peers store
      if (!database.objectStoreNames.contains('peers')) {
        database.createObjectStore('peers', { keyPath: 'id' });
      }
      
      // Profile store
      if (!database.objectStoreNames.contains('profile')) {
        database.createObjectStore('profile', { keyPath: 'id' });
      }
      
      // Backups store
      if (!database.objectStoreNames.contains('backups')) {
        const backupStore = database.createObjectStore('backups', { keyPath: 'id' });
        backupStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      
      // Files store (for large files)
      if (!database.objectStoreNames.contains('files')) {
        database.createObjectStore('files', { keyPath: 'id' });
      }
    };
  });
}

export const StorageService = {
  // Messages
  async getMessagesForChat(chatId: string): Promise<ChatMessage[]> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('messages', 'readonly');
        const store = tx.objectStore('messages');
        const index = store.index('chatId');
        const request = index.getAll(chatId);
        
        request.onsuccess = () => {
          const messages = request.result || [];
          messages.sort((a, b) => a.timestamp - b.timestamp);
          resolve(messages);
        };
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to get messages:', e);
      return [];
    }
  },
  
  async saveMessage(msg: ChatMessage): Promise<void> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('messages', 'readwrite');
        const store = tx.objectStore('messages');
        const request = store.put(msg);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to save message:', e);
    }
  },
  
  async deleteMessage(msgId: string): Promise<void> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('messages', 'readwrite');
        const store = tx.objectStore('messages');
        const request = store.delete(msgId);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to delete message:', e);
    }
  },
  
  async updateMessageStatus(msgId: string, status: MessageStatus): Promise<void> {
    try {
      const database = await getDB();
      const tx = database.transaction('messages', 'readwrite');
      const store = tx.objectStore('messages');
      
      const getReq = store.get(msgId);
      getReq.onsuccess = () => {
        if (getReq.result) {
          const updated = { ...getReq.result, status };
          store.put(updated);
        }
      };
    } catch (e) {
      console.error('Failed to update message status:', e);
    }
  },
  
  // Chats
  async saveChat(chat: Chat): Promise<void> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('chats', 'readwrite');
        const store = tx.objectStore('chats');
        const request = store.put(chat);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to save chat:', e);
    }
  },
  
  async getAllChats(): Promise<Chat[]> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('chats', 'readonly');
        const store = tx.objectStore('chats');
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to get chats:', e);
      return [];
    }
  },
  
  async updateChatUnread(chatId: string, count: number): Promise<void> {
    try {
      const database = await getDB();
      const tx = database.transaction('chats', 'readwrite');
      const store = tx.objectStore('chats');
      
      const getReq = store.get(chatId);
      getReq.onsuccess = () => {
        if (getReq.result) {
          const updated = { ...getReq.result, unreadCount: count };
          store.put(updated);
        }
      };
    } catch (e) {
      console.error('Failed to update chat unread:', e);
    }
  },
  
  // Peers
  async savePeer(peer: Peer): Promise<void> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('peers', 'readwrite');
        const store = tx.objectStore('peers');
        const request = store.put(peer);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to save peer:', e);
    }
  },
  
  async getAllPeers(): Promise<Peer[]> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('peers', 'readonly');
        const store = tx.objectStore('peers');
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to get peers:', e);
      return [];
    }
  },
  
  // Profile
  async saveProfile(profile: UserProfile): Promise<void> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('profile', 'readwrite');
        const store = tx.objectStore('profile');
        const request = store.put(profile);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to save profile:', e);
    }
  },
  
  async getProfile(): Promise<UserProfile | null> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('profile', 'readonly');
        const store = tx.objectStore('profile');
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result?.[0] || null);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to get profile:', e);
      return null;
    }
  },
  
  // Backups
  async createBackup(encryptedData: string): Promise<string> {
    try {
      const database = await getDB();
      const id = 'backup_' + Date.now();
      
      return new Promise((resolve, reject) => {
        const tx = database.transaction('backups', 'readwrite');
        const store = tx.objectStore('backups');
        const request = store.put({
          id,
          data: encryptedData,
          timestamp: Date.now()
        });
        
        request.onsuccess = () => resolve(id);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to create backup:', e);
      return '';
    }
  },
  
  async getAllBackups(): Promise<{ id: string; timestamp: number }[]> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('backups', 'readonly');
        const store = tx.objectStore('backups');
        const request = store.getAll();
        
        request.onsuccess = () => {
          const backups = (request.result || []).map((b: any) => ({
            id: b.id,
            timestamp: b.timestamp
          }));
          backups.sort((a: { timestamp: number }, b: { timestamp: number }) => b.timestamp - a.timestamp);
          resolve(backups);
        };
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to get backups:', e);
      return [];
    }
  },
  
  async deleteOldBackups(maxBackups: number = 30): Promise<void> {
    try {
      const backups = await this.getAllBackups();
      if (backups.length <= maxBackups) return;
      
      const database = await getDB();
      const toDelete = backups.slice(maxBackups);
      
      const tx = database.transaction('backups', 'readwrite');
      const store = tx.objectStore('backups');
      
      for (const backup of toDelete) {
        store.delete(backup.id);
      }
    } catch (e) {
      console.error('Failed to delete old backups:', e);
    }
  },
  
  // Export all data for backup
  async exportAllData(): Promise<object> {
    try {
      const profile = await this.getProfile();
      const chats = await this.getAllChats();
      const peers = await this.getAllPeers();
      
      // Get all messages
      const database = await getDB();
      const messages: ChatMessage[] = await new Promise((resolve, reject) => {
        const tx = database.transaction('messages', 'readonly');
        const store = tx.objectStore('messages');
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
      
      return {
        version: 1,
        exportedAt: Date.now(),
        profile,
        chats,
        peers,
        messages
      };
    } catch (e) {
      console.error('Failed to export data:', e);
      return {};
    }
  },
  
  // Import data from backup
  async importData(data: any): Promise<boolean> {
    try {
      const database = await getDB();
      
      if (data.profile) {
        const tx = database.transaction('profile', 'readwrite');
        tx.objectStore('profile').put(data.profile);
      }
      
      if (data.chats?.length) {
        const tx = database.transaction('chats', 'readwrite');
        const store = tx.objectStore('chats');
        for (const chat of data.chats) {
          store.put(chat);
        }
      }
      
      if (data.peers?.length) {
        const tx = database.transaction('peers', 'readwrite');
        const store = tx.objectStore('peers');
        for (const peer of data.peers) {
          store.put(peer);
        }
      }
      
      if (data.messages?.length) {
        const tx = database.transaction('messages', 'readwrite');
        const store = tx.objectStore('messages');
        for (const msg of data.messages) {
          store.put(msg);
        }
      }
      
      return true;
    } catch (e) {
      console.error('Failed to import data:', e);
      return false;
    }
  },
  
  // Files (for large files > 100KB)
  async saveFile(id: string, data: string): Promise<void> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('files', 'readwrite');
        const store = tx.objectStore('files');
        const request = store.put({ id, data, savedAt: Date.now() });
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to save file:', e);
    }
  },
  
  async getFile(id: string): Promise<string | null> {
    try {
      const database = await getDB();
      return new Promise((resolve, reject) => {
        const tx = database.transaction('files', 'readonly');
        const store = tx.objectStore('files');
        const request = store.get(id);
        
        request.onsuccess = () => resolve(request.result?.data || null);
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error('Failed to get file:', e);
      return null;
    }
  },
  
  // Clear all data
  async clearAll(): Promise<void> {
    try {
      const database = await getDB();
      const stores = ['messages', 'chats', 'peers', 'profile', 'backups', 'files'];
      
      for (const storeName of stores) {
        const tx = database.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
      }
    } catch (e) {
      console.error('Failed to clear data:', e);
    }
  }
};
