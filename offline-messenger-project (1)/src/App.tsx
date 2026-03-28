import { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from './store/useStore';
import { ChatMessage, Peer, translations } from './types';
import { QRCodeSVG } from 'qrcode.react';
import { p2pService } from './services/p2p';
import { encryptionService } from './services/encryption';
import { StorageService } from './services/storage';

// Stickers data
const STICKERS = ['😀', '😂', '🥹', '😍', '🤩', '😎', '🥳', '😤', '😭', '🤯', '💀', '👻', '👽', '🤖', '💩', '🎃', '❤️', '🔥', '⭐', '🌈', '🎉', '🎊', '💯', '✅', '👍', '👎', '👏', '🙏', '💪', '🤝'];

// Auto backup interval (24 hours)
const BACKUP_INTERVAL = 24 * 60 * 60 * 1000;
const MAX_BACKUPS = 30;

export default function App() {
  const store = useStore();
  const t = translations[store.language];
  
  const [activeTab, setActiveTab] = useState<'chats' | 'contacts' | 'settings' | 'stats'>('chats');
  const [messageInput, setMessageInput] = useState('');
  const [showStickers, setShowStickers] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [licenseKey, setLicenseKey] = useState('');
  const [licenseMessage, setLicenseMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [showSelfDestructMenu, setShowSelfDestructMenu] = useState(false);
  const [selfDestructTime, setSelfDestructTime] = useState<number | null>(null);
  const [showScheduleMenu, setShowScheduleMenu] = useState(false);
  const [scheduledDateTime, setScheduledDateTime] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Trial calculation
  const trialDays = 30;
  const elapsed = (Date.now() - (store.subscriptionStartDate || Date.now())) / (1000 * 60 * 60 * 24);
  const remainingDays = Math.max(0, trialDays - elapsed);
  const batteryPercent = Math.min(100, Math.max(0, (remainingDays / trialDays) * 100));

  // Initialize P2P and encryption
  useEffect(() => {
    if (store.profile) {
      p2pService.setUser(store.profile);
      p2pService.startDiscovery();
      
      // Initialize encryption with PIN
      if (store.pinCode) {
        encryptionService.initFromPin(store.pinCode);
      }

      // Listen for P2P messages
      const unsubscribe = p2pService.onMessage((msg) => {
        switch (msg.type) {
          case 'discovery':
          case 'discovery-reply':
            const newPeer: Peer = {
              id: msg.senderId,
              name: msg.payload.name,
              avatar: msg.payload.avatar,
              status: msg.payload.status,
              color: msg.payload.color,
              online: true,
              lastSeen: Date.now()
            };
            store.addPeer(newPeer);
            
            if (msg.type === 'discovery') {
              p2pService.replyDiscovery(msg.senderId);
            }
            break;
            
          case 'ping':
            p2pService.pong(msg.senderId);
            store.updatePeer(msg.senderId, { online: true, lastSeen: Date.now() });
            break;
            
          case 'pong':
            store.updatePeer(msg.senderId, { online: true, lastSeen: Date.now() });
            break;
            
          case 'chat-message':
            const chatMsg = msg.payload as ChatMessage;
            // Set chatId to sender's ID for incoming messages
            chatMsg.chatId = msg.senderId;
            store.addMessage(chatMsg);
            store.updateStats({ messagesReceived: store.stats.messagesReceived + 1 });
            
            // Send delivered receipt
            p2pService.sendDelivered(chatMsg.id, msg.senderId);
            break;
            
          case 'message-delivered':
            store.updateMessageStatus(msg.payload.messageId, 'delivered');
            break;
            
          case 'message-read':
            for (const msgId of msg.payload.messageIds) {
              store.updateMessageStatus(msgId, 'read');
            }
            break;
            
          case 'typing':
            store.setChatTyping(msg.senderId, true);
            break;
            
          case 'stop-typing':
            store.setChatTyping(msg.senderId, false);
            break;

          case 'call-offer':
            store.setIncomingCall(msg.payload.call);
            break;
            
          case 'call-answer':
          case 'call-reject':
          case 'call-end':
            store.setActiveCall(null);
            store.setIncomingCall(null);
            break;
        }
      });

      return () => {
        unsubscribe();
        p2pService.stopDiscovery();
      };
    }
  }, [store.profile?.id]);

  // Auto backup
  useEffect(() => {
    const lastBackup = localStorage.getItem('airchat-last-backup');
    const shouldBackup = !lastBackup || (Date.now() - parseInt(lastBackup)) > BACKUP_INTERVAL;
    
    const doBackup = async () => {
      if (store.profile && encryptionService.isReady()) {
        const data = await StorageService.exportAllData();
        const encrypted = await encryptionService.encryptBackup(data);
        await StorageService.createBackup(encrypted);
        await StorageService.deleteOldBackups(MAX_BACKUPS);
        localStorage.setItem('airchat-last-backup', Date.now().toString());
        console.log('Auto backup completed');
      }
    };
    
    if (shouldBackup && store.profile) {
      doBackup();
    }
    
    // Schedule next backup
    const interval = setInterval(doBackup, BACKUP_INTERVAL);
    return () => clearInterval(interval);
  }, [store.profile?.id]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [store.messages]);

  // Self-destruct messages handler
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      store.messages.forEach(msg => {
        if (msg.isSelfDestruct && msg.expiresAt && msg.expiresAt < now) {
          store.deleteMessage(msg.id);
        }
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [store.messages]);

  // Send message
  const sendMessage = useCallback((text?: string, type: ChatMessage['type'] = 'text', fileData?: any) => {
    const content = text || messageInput.trim();
    if (!content && type === 'text') return;
    if (!store.activeChatId || !store.profile) return;

    const newMsg: ChatMessage = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      chatId: store.activeChatId,
      senderId: store.profile.id,
      type,
      text: type === 'text' || type === 'sticker' ? content : undefined,
      file: fileData,
      status: 'sent',
      timestamp: Date.now(),
      isSelfDestruct: selfDestructTime !== null,
      selfDestructSeconds: selfDestructTime || undefined,
      expiresAt: selfDestructTime ? Date.now() + (selfDestructTime * 1000) : undefined,
      isScheduled: scheduledDateTime ? true : false,
      scheduledAt: scheduledDateTime ? new Date(scheduledDateTime).getTime() : undefined
    };

    // If scheduled, save for later
    if (newMsg.isScheduled && newMsg.scheduledAt) {
      // TODO: Implement scheduled messages queue
      console.log('Message scheduled for:', new Date(newMsg.scheduledAt));
    }

    store.addMessage(newMsg);
    p2pService.sendChatMessage(newMsg, store.activeChatId);
    
    setMessageInput('');
    setSelfDestructTime(null);
    setShowSelfDestructMenu(false);
    setScheduledDateTime('');
    setShowScheduleMenu(false);
    store.updateStats({ messagesSent: store.stats.messagesSent + 1 });
  }, [messageInput, store.activeChatId, store.profile, selfDestructTime, scheduledDateTime]);

  // Handle file selection
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Check file size (100 MB limit)
    if (file.size > 100 * 1024 * 1024) {
      alert('Файл слишком большой. Максимум 100 МБ.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      const fileData = {
        name: file.name,
        size: file.size,
        type: file.type,
        data: base64
      };
      
      let msgType: ChatMessage['type'] = 'file';
      if (file.type.startsWith('image/')) msgType = 'image';
      else if (file.type.startsWith('video/')) msgType = 'video';
      else if (file.type.startsWith('audio/')) msgType = 'audio';
      
      sendMessage(file.name, msgType, fileData);
      store.updateStats({ 
        filesShared: store.stats.filesShared + 1,
        dataTransferred: store.stats.dataTransferred + file.size
      });
    };
    reader.readAsDataURL(file);
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      
      mediaRecorder.ondataavailable = (e) => {
        audioChunksRef.current.push(e.data);
      };
      
      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const fileData = {
            name: 'voice_' + Date.now() + '.webm',
            size: audioBlob.size,
            type: 'audio/webm',
            data: reader.result as string
          };
          sendMessage('Голосовое сообщение', 'voice', fileData);
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };
      
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording:', err);
      alert('Не удалось получить доступ к микрофону');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // Typing indicator
  const handleTyping = () => {
    if (store.activeChatId) {
      p2pService.sendTyping(store.activeChatId);
    }
  };

  // Get current chat info
  const currentChat = store.chats.find(c => c.id === store.activeChatId);
  const currentPeer = store.peers.find(p => p.id === store.activeChatId);

  // Filter chats by search
  const filteredChats = store.chats.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) && !c.isArchived
  );
  const pinnedChats = filteredChats.filter(c => c.isPinned);
  const regularChats = filteredChats.filter(c => !c.isPinned);

  // ==================== RENDER ====================

  // PIN Screen
  if (!store.isUnlocked) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-zinc-950 to-black flex items-center justify-center">
        <div className="bg-zinc-900 p-10 rounded-3xl w-full max-w-xs border border-zinc-800">
          <div className="text-center mb-8">
            <div className="text-5xl mb-4">🔐</div>
            <h2 className="text-2xl font-semibold text-white">{t.appName}</h2>
            <p className="text-zinc-500 text-sm">{t.enterPin}</p>
          </div>
          
          <div className="flex justify-center gap-3 mb-8">
            {[0,1,2,3].map(i => (
              <div key={i} className={`w-9 h-9 rounded-2xl border flex items-center justify-center text-2xl transition-all ${store.pinCode.length > i ? 'bg-violet-600 border-violet-500' : 'border-zinc-700'}`}>
                {store.pinCode.length > i ? '●' : ''}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[1,2,3,4,5,6,7,8,9,'C',0,'⌫'].map((key) => (
              <button
                key={key}
                onClick={() => {
                  if (key === 'C') store.setPinCode('');
                  else if (key === '⌫') store.setPinCode(store.pinCode.slice(0, -1));
                  else if (typeof key === 'number' && store.pinCode.length < 4) {
                    const newPin = store.pinCode + key;
                    store.setPinCode(newPin);
                    if (newPin.length === 4) {
                      encryptionService.initFromPin(newPin);
                      setTimeout(() => store.unlockApp(), 150);
                    }
                  }
                }}
                className="h-16 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 rounded-2xl text-xl font-medium text-white"
              >
                {key}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Subscription expired screen
  if (remainingDays <= 0 && !store.isSubscribed) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-purple-950 to-black flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-zinc-900 rounded-3xl p-10 border border-purple-500/30">
          <div className="text-center">
            <div className="mx-auto w-20 h-20 bg-amber-500/10 rounded-2xl flex items-center justify-center mb-6">
              <span className="text-5xl">⏰</span>
            </div>
            <h2 className="text-3xl font-bold mb-2 text-white">{t.trialEnded}</h2>
            <p className="text-zinc-400 mb-8">30 {t.trialDays} AirChat</p>

            <div className="bg-zinc-800 rounded-2xl p-6 mb-8 text-left">
              <div className="flex justify-between mb-4 text-white">
                <div>AirChat Pro</div>
                <div className="font-semibold text-emerald-400">{t.price}</div>
              </div>
              <div className="h-2.5 bg-zinc-700 rounded-full mb-3 overflow-hidden">
                <div className="h-full w-0 bg-gradient-to-r from-red-500 to-red-600 rounded-full"></div>
              </div>
              <p className="text-xs text-zinc-500">Неограниченные стикеры, групповые чаты, файлы до 100 МБ</p>
            </div>

            <button 
              onClick={() => setShowLicenseModal(true)}
              className="w-full py-4 bg-white text-black rounded-2xl font-semibold text-lg active:scale-[0.985] transition mb-3"
            >
              {t.activateLicense}
            </button>
            
            <p className="text-xs text-zinc-500">или оплатите на <span className="text-purple-400">airchat.app</span></p>
          </div>
        </div>
      </div>
    );
  }

  // Setup profile screen
  if (!store.profile) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="text-center">
          <div className="text-7xl mb-6">📡</div>
          <h1 className="text-4xl font-bold mb-3 text-white">{t.appName}</h1>
          <p className="text-zinc-400 mb-10 max-w-xs">P2P мессенджер<br />Работает без интернета</p>
          
          <input 
            id="name-input" 
            type="text" 
            placeholder={t.whatsYourName}
            className="block w-80 mx-auto bg-zinc-900 border border-zinc-700 rounded-2xl px-6 py-4 text-lg mb-6 placeholder-zinc-500 focus:outline-none focus:border-purple-500 text-white" 
          />
          
          <button onClick={() => {
            const nameEl = document.getElementById('name-input') as HTMLInputElement;
            const name = nameEl.value.trim() || "Пользователь";
            store.setProfile({
              id: "DEV-" + Math.random().toString(36).substring(2,10).toUpperCase(),
              name: name,
              avatar: "🦊",
              status: t.p2pOnline,
              color: "bg-violet-600",
              createdAt: Date.now()
            });
          }} 
          className="w-80 bg-violet-600 hover:bg-violet-500 py-4 rounded-2xl font-semibold text-lg transition text-white">
            {t.continue}
          </button>
        </div>
      </div>
    );
  }

  const profile = store.profile;

  // Main App
  return (
    <div className="h-screen flex bg-zinc-950 text-white overflow-hidden">
      {/* Sidebar */}
      <div className="w-80 border-r border-zinc-800 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-zinc-800 flex items-center gap-3">
          <div className={`w-11 h-11 rounded-2xl ${profile.color} flex items-center justify-center text-3xl flex-shrink-0`}>
            {profile.avatar}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{profile.name}</div>
            <div className="text-xs text-emerald-400 flex items-center gap-1">
              <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
              {t.online}
            </div>
          </div>
          
          {/* Battery indicator */}
          <button 
            onClick={() => setShowLicenseModal(true)} 
            className="flex items-center gap-1 text-xs px-2 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-full"
            title={`${Math.floor(remainingDays)} дней осталось`}
          >
            <div className="w-6 h-3 border border-zinc-600 rounded-sm overflow-hidden">
              <div 
                className={`h-full transition-all ${batteryPercent > 20 ? 'bg-emerald-500' : 'bg-red-500'}`}
                style={{ width: `${batteryPercent}%` }}
              />
            </div>
            <span className={batteryPercent > 20 ? 'text-emerald-400' : 'text-red-400'}>
              {Math.floor(remainingDays)}д
            </span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800 text-sm">
          {(['chats', 'contacts', 'settings', 'stats'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-3 font-medium transition-colors ${activeTab === tab ? 'border-b-2 border-violet-500 text-white' : 'text-zinc-400 hover:text-zinc-300'}`}
            >
              {tab === 'chats' && '💬'}
              {tab === 'contacts' && '👥'}
              {tab === 'settings' && '⚙️'}
              {tab === 'stats' && '📊'}
            </button>
          ))}
        </div>

        {/* Search (for chats tab) */}
        {activeTab === 'chats' && (
          <div className="p-3">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="🔍 Поиск..."
              className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-violet-500"
            />
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-auto p-3 space-y-1">
          {/* Chats Tab */}
          {activeTab === 'chats' && (
            <>
              {pinnedChats.length > 0 && (
                <div className="text-xs text-zinc-500 px-2 mb-2">📌 ЗАКРЕПЛЁННЫЕ</div>
              )}
              {pinnedChats.map(chat => (
                <ChatItem key={chat.id} chat={chat} onClick={() => store.setActiveChat(chat.id)} isActive={store.activeChatId === chat.id} />
              ))}
              
              {pinnedChats.length > 0 && regularChats.length > 0 && (
                <div className="text-xs text-zinc-500 px-2 my-2">ВСЕ ЧАТЫ</div>
              )}
              {regularChats.map(chat => (
                <ChatItem key={chat.id} chat={chat} onClick={() => store.setActiveChat(chat.id)} isActive={store.activeChatId === chat.id} />
              ))}
              
              {filteredChats.length === 0 && (
                <div className="text-center text-zinc-500 py-10">
                  <div className="text-4xl mb-3">💬</div>
                  <p className="text-sm">Нет чатов</p>
                </div>
              )}
            </>
          )}

          {/* Contacts Tab */}
          {activeTab === 'contacts' && (
            <>
              <div className="text-xs text-zinc-500 px-2 mb-2">
                ОНЛАЙН ({store.peers.filter(p => p.online).length})
              </div>
              {store.peers.map(peer => (
                <div 
                  key={peer.id}
                  onClick={() => store.setActiveChat(peer.id)}
                  className="flex items-center gap-3 p-3 hover:bg-zinc-900 rounded-2xl cursor-pointer"
                >
                  <div className={`w-10 h-10 rounded-2xl ${peer.color || 'bg-zinc-700'} flex items-center justify-center text-2xl relative`}>
                    {peer.avatar}
                    {peer.online && (
                      <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-zinc-950"></div>
                    )}
                  </div>
                  <div>
                    <div className="font-medium">{peer.name}</div>
                    <div className={`text-xs ${peer.online ? 'text-emerald-400' : 'text-zinc-500'}`}>
                      {peer.online ? t.online : t.offline}
                    </div>
                  </div>
                </div>
              ))}
              
              {store.peers.length === 0 && (
                <div className="text-center text-zinc-500 py-6">
                  <div className="text-3xl mb-2">📡</div>
                  <p className="text-sm">Поиск устройств...</p>
                </div>
              )}

              {/* QR Code */}
              <div className="mt-6 px-2">
                <div className="text-xs text-zinc-500 mb-3">{t.yourQrCode}</div>
                <div className="bg-white p-4 rounded-3xl inline-block">
                  <QRCodeSVG value={profile.id} size={160} />
                </div>
                <div className="text-center text-[10px] text-zinc-500 mt-3 font-mono">{profile.id}</div>
                <button 
                  onClick={() => navigator.clipboard.writeText(profile.id)}
                  className="w-full mt-3 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-sm"
                >
                  📋 Скопировать ID
                </button>
              </div>
            </>
          )}

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              {/* Language */}
              <div className="bg-zinc-900 rounded-2xl p-4">
                <div className="text-xs text-zinc-500 mb-3">🌐 ЯЗЫК</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['ru', 'en', 'az', 'lez'] as const).map(lang => (
                    <button
                      key={lang}
                      onClick={() => store.setLanguage(lang)}
                      className={`py-2 rounded-xl text-sm ${store.language === lang ? 'bg-violet-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
                    >
                      {lang === 'ru' && '🇷🇺 Русский'}
                      {lang === 'en' && '🇬🇧 English'}
                      {lang === 'az' && '🇦🇿 Azərbaycan'}
                      {lang === 'lez' && '🏔️ Лезги'}
                    </button>
                  ))}
                </div>
              </div>
              
              {/* Theme */}
              <div className="bg-zinc-900 rounded-2xl p-4">
                <div className="text-xs text-zinc-500 mb-3">🎨 ТЕМА</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['dark', 'light', 'blue', 'green', 'pink', 'orange'] as const).map(theme => (
                    <button
                      key={theme}
                      onClick={() => store.setTheme(theme)}
                      className={`py-2 rounded-xl text-sm ${store.theme === theme ? 'ring-2 ring-violet-500' : ''} ${
                        theme === 'dark' ? 'bg-zinc-800' :
                        theme === 'light' ? 'bg-zinc-200 text-black' :
                        theme === 'blue' ? 'bg-blue-600' :
                        theme === 'green' ? 'bg-emerald-600' :
                        theme === 'pink' ? 'bg-pink-600' :
                        'bg-orange-600'
                      }`}
                    >
                      {theme === 'dark' && '🌙'}
                      {theme === 'light' && '☀️'}
                      {theme === 'blue' && '💙'}
                      {theme === 'green' && '💚'}
                      {theme === 'pink' && '💗'}
                      {theme === 'orange' && '🧡'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Backup */}
              <div className="bg-zinc-900 rounded-2xl p-4">
                <div className="text-xs text-zinc-500 mb-3">💾 БЭКАП</div>
                <p className="text-xs text-zinc-400 mb-3">Автоматически каждые 24 часа</p>
                <button 
                  onClick={async () => {
                    const data = await StorageService.exportAllData();
                    const encrypted = await encryptionService.encryptBackup(data);
                    const blob = new Blob([encrypted], { type: 'text/plain' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `airchat-backup-${Date.now()}.enc`;
                    a.click();
                  }}
                  className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-sm"
                >
                  📤 Экспорт
                </button>
              </div>
              
              {/* Lock */}
              <button 
                onClick={() => store.lockApp()}
                className="w-full py-3 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-2xl"
              >
                🔒 Заблокировать
              </button>
            </div>
          )}

          {/* Stats Tab */}
          {activeTab === 'stats' && (
            <div className="space-y-3">
              <StatCard icon="📤" label="Отправлено" value={store.stats.messagesSent} />
              <StatCard icon="📥" label="Получено" value={store.stats.messagesReceived} />
              <StatCard icon="📞" label="Звонков" value={store.stats.callsMade} />
              <StatCard icon="📎" label="Файлов" value={store.stats.filesShared} />
              <StatCard icon="📊" label="Трафик" value={formatBytes(store.stats.dataTransferred)} />
            </div>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {store.activeChatId ? (
          <>
            {/* Chat Header */}
            <div className="h-16 border-b border-zinc-800 px-5 flex items-center justify-between bg-zinc-900">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl ${currentPeer?.color || currentChat?.color || 'bg-zinc-700'} flex items-center justify-center text-2xl`}>
                  {currentPeer?.avatar || currentChat?.avatar || '👤'}
                </div>
                <div>
                  <div className="font-medium">{currentPeer?.name || currentChat?.name || 'Чат'}</div>
                  <div className="text-xs text-emerald-400 flex items-center gap-1">
                    {currentChat?.typing ? (
                      <span className="text-violet-400">{t.typing}</span>
                    ) : (
                      <>
                        <span className="text-emerald-400">🔒 {t.encrypted}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="flex gap-2">
                <button 
                  onClick={() => {
                    if (currentPeer) {
                      store.setActiveCall({
                        id: 'call_' + Date.now(),
                        callerId: profile.id,
                        callerName: profile.name,
                        callerAvatar: profile.avatar,
                        receiverId: currentPeer.id,
                        type: 'audio',
                        status: 'ringing'
                      });
                      store.updateStats({ callsMade: store.stats.callsMade + 1 });
                    }
                  }}
                  className="p-2 hover:bg-zinc-800 rounded-xl"
                >
                  📞
                </button>
                <button 
                  onClick={() => {
                    if (currentPeer) {
                      store.setActiveCall({
                        id: 'call_' + Date.now(),
                        callerId: profile.id,
                        callerName: profile.name,
                        callerAvatar: profile.avatar,
                        receiverId: currentPeer.id,
                        type: 'video',
                        status: 'ringing'
                      });
                      store.updateStats({ callsMade: store.stats.callsMade + 1 });
                    }
                  }}
                  className="p-2 hover:bg-zinc-800 rounded-xl"
                >
                  📹
                </button>
                <button 
                  onClick={() => store.togglePinChat(store.activeChatId!)}
                  className={`p-2 hover:bg-zinc-800 rounded-xl ${currentChat?.isPinned ? 'text-amber-400' : ''}`}
                >
                  📌
                </button>
                <button 
                  onClick={() => store.toggleMuteChat(store.activeChatId!)}
                  className={`p-2 hover:bg-zinc-800 rounded-xl ${currentChat?.isMuted ? 'text-red-400' : ''}`}
                >
                  {currentChat?.isMuted ? '🔇' : '🔔'}
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 p-6 overflow-auto space-y-4 bg-[radial-gradient(#27272a_1px,transparent_1px)] bg-[length:30px_30px]">
              {store.messages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500">
                  <div className="text-6xl mb-6 opacity-30">💬</div>
                  <p>{t.noMessages}</p>
                  <p className="text-xs mt-2">{t.sendFirstMessage}</p>
                </div>
              )}
              
              {store.messages.map(msg => (
                <MessageBubble key={msg.id} message={msg} isOwn={msg.senderId === profile.id} />
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 bg-zinc-900 border-t border-zinc-800">
              {/* Options Row */}
              <div className="flex gap-2 mb-3">
                {/* Self-destruct */}
                <div className="relative">
                  <button 
                    onClick={() => setShowSelfDestructMenu(!showSelfDestructMenu)}
                    className={`px-3 py-1.5 rounded-xl text-sm ${selfDestructTime ? 'bg-red-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
                  >
                    💣 {selfDestructTime ? `${selfDestructTime}с` : ''}
                  </button>
                  {showSelfDestructMenu && (
                    <div className="absolute bottom-full left-0 mb-2 bg-zinc-800 rounded-xl p-2 shadow-xl">
                      {[10, 30, 60, 300].map(sec => (
                        <button
                          key={sec}
                          onClick={() => { setSelfDestructTime(sec); setShowSelfDestructMenu(false); }}
                          className="block w-full text-left px-3 py-1.5 hover:bg-zinc-700 rounded-lg text-sm"
                        >
                          {sec}с
                        </button>
                      ))}
                      <button
                        onClick={() => { setSelfDestructTime(null); setShowSelfDestructMenu(false); }}
                        className="block w-full text-left px-3 py-1.5 hover:bg-zinc-700 rounded-lg text-sm text-red-400"
                      >
                        Отмена
                      </button>
                    </div>
                  )}
                </div>

                {/* Schedule */}
                <div className="relative">
                  <button 
                    onClick={() => setShowScheduleMenu(!showScheduleMenu)}
                    className={`px-3 py-1.5 rounded-xl text-sm ${scheduledDateTime ? 'bg-blue-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
                  >
                    ⏰
                  </button>
                  {showScheduleMenu && (
                    <div className="absolute bottom-full left-0 mb-2 bg-zinc-800 rounded-xl p-3 shadow-xl">
                      <input
                        type="datetime-local"
                        value={scheduledDateTime}
                        onChange={e => setScheduledDateTime(e.target.value)}
                        className="bg-zinc-700 rounded-lg px-3 py-2 text-sm"
                      />
                      <button
                        onClick={() => setShowScheduleMenu(false)}
                        className="mt-2 w-full py-1.5 bg-violet-600 rounded-lg text-sm"
                      >
                        OK
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Main Input Row */}
              <div className="flex gap-2">
                <button 
                  onClick={() => setShowStickers(!showStickers)} 
                  className="px-4 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-2xl text-xl"
                >
                  😀
                </button>
                
                <button 
                  onClick={() => fileInputRef.current?.click()} 
                  className="px-4 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-2xl text-xl"
                >
                  📎
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => { setMessageInput(e.target.value); handleTyping(); }}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                  placeholder={t.messagePlaceholder}
                  className="flex-1 bg-zinc-800 border border-zinc-700 focus:border-violet-500 rounded-2xl px-5 py-3 outline-none"
                />
                
                {messageInput.trim() ? (
                  <button 
                    onClick={() => sendMessage()}
                    className="px-6 bg-violet-600 hover:bg-violet-500 rounded-2xl font-medium"
                  >
                    {t.send}
                  </button>
                ) : (
                  <button 
                    onMouseDown={startRecording}
                    onMouseUp={stopRecording}
                    onMouseLeave={stopRecording}
                    className={`px-6 rounded-2xl font-medium ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-zinc-800 hover:bg-zinc-700'}`}
                  >
                    🎤
                  </button>
                )}
              </div>

              {/* Stickers Panel */}
              {showStickers && (
                <div className="mt-3 p-3 bg-zinc-800 rounded-2xl">
                  <div className="grid grid-cols-10 gap-2">
                    {STICKERS.map((sticker, i) => (
                      <button
                        key={i}
                        onClick={() => { sendMessage(sticker, 'sticker'); setShowStickers(false); }}
                        className="text-2xl hover:scale-125 transition-transform p-1"
                      >
                        {sticker}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center flex-col text-zinc-500">
            <div className="text-[120px] mb-6 opacity-10">📡</div>
            <h3 className="text-2xl mb-3">{t.welcome}</h3>
            <p className="max-w-xs text-center">{t.selectContact}</p>
          </div>
        )}
      </div>

      {/* License Modal */}
      {showLicenseModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 rounded-3xl w-full max-w-md p-8">
            <h3 className="text-2xl font-semibold mb-2">{t.activateLicense}</h3>
            <p className="text-zinc-400 mb-6">{t.licenseKey}</p>
            
            <input
              type="text"
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-2xl px-5 py-4 text-lg font-mono tracking-widest mb-6 focus:outline-none focus:border-emerald-500"
            />

            {licenseMessage && (
              <div className={`p-3 rounded-2xl mb-4 text-sm ${licenseMessage.includes('✅') ? 'bg-emerald-900 text-emerald-300' : 'bg-red-900 text-red-300'}`}>
                {licenseMessage}
              </div>
            )}

            <div className="flex gap-3">
              <button 
                onClick={() => { setShowLicenseModal(false); setLicenseKey(''); setLicenseMessage(''); }}
                className="flex-1 py-3.5 rounded-2xl border border-zinc-700 hover:bg-zinc-800"
              >
                {t.cancel}
              </button>
              <button 
                onClick={() => {
                  if (licenseKey.length > 8) {
                    store.activateSubscription();
                    setLicenseMessage("✅ " + t.activated);
                    setTimeout(() => {
                      setShowLicenseModal(false);
                      setLicenseKey('');
                      setLicenseMessage('');
                    }, 1400);
                  } else {
                    setLicenseMessage("❌ " + t.invalidKey);
                  }
                }}
                className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-500 rounded-2xl font-semibold"
              >
                {t.activate}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming Call */}
      {store.incomingCall && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
          <div className="text-center">
            <div className="text-8xl mb-6 animate-bounce">{store.incomingCall.callerAvatar}</div>
            <h2 className="text-2xl font-bold mb-2">{store.incomingCall.callerName}</h2>
            <p className="text-zinc-400 mb-8">
              {store.incomingCall.type === 'video' ? '📹 Видеозвонок' : '📞 Аудиозвонок'}
            </p>
            <div className="flex gap-4 justify-center">
              <button 
                onClick={() => store.setIncomingCall(null)}
                className="w-16 h-16 bg-red-600 hover:bg-red-500 rounded-full text-2xl"
              >
                ❌
              </button>
              <button 
                onClick={() => {
                  store.setActiveCall(store.incomingCall);
                  store.setIncomingCall(null);
                }}
                className="w-16 h-16 bg-emerald-600 hover:bg-emerald-500 rounded-full text-2xl"
              >
                ✅
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Call */}
      {store.activeCall && (
        <div className="fixed inset-0 bg-gradient-to-b from-zinc-900 to-black flex items-center justify-center z-50">
          <div className="text-center">
            <div className="text-8xl mb-6">{currentPeer?.avatar || '👤'}</div>
            <h2 className="text-2xl font-bold mb-2">{currentPeer?.name || 'Звонок'}</h2>
            <p className="text-emerald-400 mb-8">
              {store.activeCall.type === 'video' ? '📹 Видеозвонок' : '📞 Аудиозвонок'} • Подключение...
            </p>
            <button 
              onClick={() => store.setActiveCall(null)}
              className="w-16 h-16 bg-red-600 hover:bg-red-500 rounded-full text-2xl mx-auto"
            >
              📵
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Helper Components
function ChatItem({ chat, onClick, isActive }: { chat: any; onClick: () => void; isActive: boolean }) {
  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-colors ${isActive ? 'bg-violet-600/20' : 'hover:bg-zinc-900'}`}
    >
      <div className={`w-12 h-12 rounded-2xl ${chat.color || 'bg-zinc-700'} flex items-center justify-center text-2xl flex-shrink-0`}>
        {chat.avatar}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-center">
          <span className="font-medium truncate">{chat.name}</span>
          {chat.lastMessage && (
            <span className="text-xs text-zinc-500">
              {new Date(chat.lastMessage.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
        <div className="flex justify-between items-center">
          <span className="text-sm text-zinc-400 truncate">
            {chat.typing ? 'печатает...' : chat.lastMessage?.text || ''}
          </span>
          {chat.unreadCount > 0 && (
            <span className="bg-violet-600 text-xs px-2 py-0.5 rounded-full">{chat.unreadCount}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message, isOwn }: { message: ChatMessage; isOwn: boolean }) {
  const statusIcon = message.status === 'sent' ? '✓' : message.status === 'delivered' ? '✓✓' : message.status === 'read' ? '✓✓' : '⏳';
  const statusColor = message.status === 'read' ? 'text-blue-400' : 'text-zinc-500';
  
  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[70%] px-4 py-2.5 rounded-2xl ${
        isOwn 
          ? 'bg-violet-600 rounded-br-none' 
          : 'bg-zinc-800 rounded-bl-none'
      }`}>
        {message.type === 'sticker' && (
          <div className="text-5xl">{message.text}</div>
        )}
        {message.type === 'text' && (
          <div className="break-words">{message.text}</div>
        )}
        {message.type === 'image' && message.file && (
          <img src={message.file.data} alt="" className="max-w-full rounded-xl" />
        )}
        {message.type === 'video' && message.file && (
          <video src={message.file.data} controls className="max-w-full rounded-xl" />
        )}
        {(message.type === 'audio' || message.type === 'voice') && message.file && (
          <audio src={message.file.data} controls className="max-w-full" />
        )}
        {message.type === 'file' && message.file && (
          <a href={message.file.data} download={message.file.name} className="flex items-center gap-2 text-violet-300 hover:underline">
            📄 {message.file.name}
          </a>
        )}
        
        <div className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${statusColor}`}>
          {message.isSelfDestruct && <span>💣</span>}
          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          {isOwn && <span className={statusColor}>{statusIcon}</span>}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: string; label: string; value: number | string }) {
  return (
    <div className="bg-zinc-900 rounded-2xl p-4 flex items-center gap-4">
      <div className="text-3xl">{icon}</div>
      <div>
        <div className="text-2xl font-bold">{value}</div>
        <div className="text-xs text-zinc-500">{label}</div>
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
