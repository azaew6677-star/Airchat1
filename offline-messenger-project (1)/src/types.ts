// ===== User & Identity =====
export interface UserProfile {
  id: string;
  name: string;
  avatar: string; // emoji or base64
  status: string;
  color: string;
  createdAt: number;
}

export interface Peer {
  id: string;
  name: string;
  avatar: string;
  status: string;
  color: string;
  online: boolean;
  lastSeen: number;
}

// ===== Messages =====
export type MessageType = 'text' | 'image' | 'file' | 'audio' | 'video' | 'system' | 'sticker' | 'gif' | 'voice';

export type Language = 'ru' | 'en' | 'az' | 'lez';
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read';

export interface FileAttachment {
  name: string;
  size: number;
  type: string;
  data: string; // base64
  thumbnail?: string; // base64 thumbnail for images/video
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName?: string; // for groups
  type: MessageType;
  text?: string;
  file?: FileAttachment;
  status: MessageStatus;
  timestamp: number;
  replyTo?: string;
  isSelfDestruct?: boolean;
  selfDestructSeconds?: number;
  expiresAt?: number;
  isScheduled?: boolean;
  scheduledAt?: number;
  isEdited?: boolean;
}

// ===== Calls =====
export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'missed' | 'rejected';

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  receiverId: string;
  type: CallType;
  status: CallStatus;
  startTime?: number;
  endTime?: number;
}

// ===== Chat =====
export interface Chat {
  id: string; // can be peerId or groupId
  isGroup: boolean;
  name: string;
  avatar: string;
  color: string;
  lastMessage?: ChatMessage;
  unreadCount: number;
  typing: boolean;
  isMuted: boolean;
  isPinned: boolean;
  isArchived: boolean;
  participants?: string[]; // user IDs for groups
}

// ===== P2P Protocol Messages =====
export type P2PMessageType =
  | 'discovery'
  | 'discovery-reply'
  | 'ping'
  | 'pong'
  | 'chat-message'
  | 'message-delivered'
  | 'message-read'
  | 'typing'
  | 'stop-typing'
  | 'call-offer'
  | 'call-answer'
  | 'call-reject'
  | 'call-end'
  | 'call-ice-candidate'
  | 'file-chunk'
  | 'file-complete'
  | 'user-update'
  | 'group-create'
  | 'group-message';

export interface P2PMessage {
  type: P2PMessageType;
  senderId: string;
  targetId?: string; // if null, it's for everyone or group
  payload: any;
  timestamp: number;
}

export interface Statistics {
  messagesSent: number;
  messagesReceived: number;
  callsMade: number;
  filesShared: number;
  dataTransferred: number; // in bytes
}

// ===== Translations =====
export interface Translations {
  appName: string;
  enterPin: string;
  chats: string;
  contacts: string;
  stats: string;
  settings: string;
  online: string;
  offline: string;
  typing: string;
  send: string;
  messagePlaceholder: string;
  noMessages: string;
  sendFirstMessage: string;
  welcome: string;
  selectContact: string;
  yourQrCode: string;
  trialEnded: string;
  trialDays: string;
  activateLicense: string;
  licenseKey: string;
  activate: string;
  cancel: string;
  invalidKey: string;
  activated: string;
  whatsYourName: string;
  continue: string;
  p2pOnline: string;
  encrypted: string;
  today: string;
  yesterday: string;
  price: string;
}

export const translations: Record<Language, Translations> = {
  ru: {
    appName: 'AirChat',
    enterPin: 'Введите PIN-код',
    chats: 'Чаты',
    contacts: 'Контакты',
    stats: 'Статистика',
    settings: 'Настройки',
    online: 'Онлайн',
    offline: 'Не в сети',
    typing: 'печатает...',
    send: 'Отправить',
    messagePlaceholder: 'Сообщение...',
    noMessages: 'Сообщений пока нет',
    sendFirstMessage: 'Отправьте первое сообщение',
    welcome: 'Добро пожаловать в AirChat',
    selectContact: 'Выберите контакт или поделитесь своим QR-кодом',
    yourQrCode: 'ВАШ QR КОД',
    trialEnded: 'Пробный период завершён',
    trialDays: 'дней бесплатно',
    activateLicense: 'Активация подписки',
    licenseKey: 'Лицензионный ключ',
    activate: 'Активировать',
    cancel: 'Отмена',
    invalidKey: 'Неверный формат ключа',
    activated: 'Подписка успешно активирована!',
    whatsYourName: 'Как вас зовут?',
    continue: 'Продолжить',
    p2pOnline: 'P2P Онлайн',
    encrypted: 'Зашифровано',
    today: 'Сегодня',
    yesterday: 'Вчера',
    price: '600 ₽ / месяц'
  },
  en: {
    appName: 'AirChat',
    enterPin: 'Enter PIN code',
    chats: 'Chats',
    contacts: 'Contacts',
    stats: 'Statistics',
    settings: 'Settings',
    online: 'Online',
    offline: 'Offline',
    typing: 'typing...',
    send: 'Send',
    messagePlaceholder: 'Message...',
    noMessages: 'No messages yet',
    sendFirstMessage: 'Send the first message',
    welcome: 'Welcome to AirChat',
    selectContact: 'Select a contact or share your QR code',
    yourQrCode: 'YOUR QR CODE',
    trialEnded: 'Trial period ended',
    trialDays: 'days free',
    activateLicense: 'Activate subscription',
    licenseKey: 'License key',
    activate: 'Activate',
    cancel: 'Cancel',
    invalidKey: 'Invalid key format',
    activated: 'Subscription activated successfully!',
    whatsYourName: 'What\'s your name?',
    continue: 'Continue',
    p2pOnline: 'P2P Online',
    encrypted: 'Encrypted',
    today: 'Today',
    yesterday: 'Yesterday',
    price: '$7 / month'
  },
  az: {
    appName: 'AirChat',
    enterPin: 'PIN kodu daxil edin',
    chats: 'Söhbətlər',
    contacts: 'Əlaqələr',
    stats: 'Statistika',
    settings: 'Parametrlər',
    online: 'Onlayn',
    offline: 'Oflayn',
    typing: 'yazır...',
    send: 'Göndər',
    messagePlaceholder: 'Mesaj...',
    noMessages: 'Hələ mesaj yoxdur',
    sendFirstMessage: 'İlk mesajı göndərin',
    welcome: 'AirChat-a xoş gəlmisiniz',
    selectContact: 'Əlaqə seçin və ya QR kodunuzu paylaşın',
    yourQrCode: 'SİZİN QR KODUNUZ',
    trialEnded: 'Sınaq müddəti bitdi',
    trialDays: 'gün pulsuz',
    activateLicense: 'Abunəliyi aktivləşdirin',
    licenseKey: 'Lisenziya açarı',
    activate: 'Aktivləşdir',
    cancel: 'Ləğv et',
    invalidKey: 'Yanlış açar formatı',
    activated: 'Abunəlik uğurla aktivləşdirildi!',
    whatsYourName: 'Adınız nədir?',
    continue: 'Davam et',
    p2pOnline: 'P2P Onlayn',
    encrypted: 'Şifrələnib',
    today: 'Bu gün',
    yesterday: 'Dünən',
    price: '12 AZN / ay'
  },
  lez: {
    appName: 'AirChat',
    enterPin: 'PIN-код кхьин',
    chats: 'Чарар',
    contacts: 'Дустар',
    stats: 'Статистика',
    settings: 'Параметрар',
    online: 'Онлайн',
    offline: 'Офлайн',
    typing: 'кхьизва...',
    send: 'Ракъурун',
    messagePlaceholder: 'Хабар...',
    noMessages: 'Хабарар авачIир',
    sendFirstMessage: 'Сад хабар ракъура',
    welcome: 'AirChat-да кьведа',
    selectContact: 'Дуст хкягъа я QR-код пайда',
    yourQrCode: 'ВИНИ QR КОД',
    trialEnded: 'Тестдин вахт акьалтIа',
    trialDays: 'гьюнер пулсуз',
    activateLicense: 'Абонемент активдаь',
    licenseKey: 'Лицензиядин ачар',
    activate: 'Активдаьн',
    cancel: 'Къагъурун',
    invalidKey: 'Ачар дуьздач',
    activated: 'Абонемент кьабулна!',
    whatsYourName: 'Вун вуж я?',
    continue: 'Давам',
    p2pOnline: 'P2P Онлайн',
    encrypted: 'Шифрна',
    today: 'Ириз',
    yesterday: 'Накь',
    price: '600 ₽ / варз'
  }
};
