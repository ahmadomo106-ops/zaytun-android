import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, EmailAuthProvider, reauthenticateWithCredential, deleteUser } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where,
  orderBy, limit, onSnapshot, getDocs, serverTimestamp, writeBatch, runTransaction, FieldPath
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// SYRIX dedicated Firebase project.
const firebaseConfig = {
  apiKey: 'AIzaSyDfYSoJQvp1cyQYDomSfT7IdvCN-AMWKtA',
  authDomain: 'syrix-506.firebaseapp.com',
  projectId: 'syrix-506',
  storageBucket: 'syrix-506.firebasestorage.app',
  messagingSenderId: '1039252227122',
  appId: '1:1039252227122:web:bcf2ff7dd4fdc873dbe82b'
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let authUnsubscribe = null;

const clean = value => String(value ?? '').trim();
const profileRef = uid => doc(db, 'users', uid);
const chatRef = chatId => doc(db, 'chats', chatId);
const messagesRef = chatId => collection(db, 'chats', chatId, 'messages');
const userSubRef = (uid, sub, id) => doc(db, 'users', uid, sub, id);
const usernameRef = handle => doc(db, 'usernames', handle);

function friendlyError(error) {
  const messages = {
    'auth/email-already-in-use': 'هذا البريد الإلكتروني مسجل مسبقاً.',
    'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة.',
    'auth/weak-password': 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.',
    'auth/invalid-credential': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'auth/too-many-requests': 'محاولات كثيرة. حاول لاحقاً.',
    'auth/network-request-failed': 'تعذر الاتصال. تحقق من الإنترنت.',
    'permission-denied': 'رفضت قواعد Firestore العملية. يجب نشر قواعد SYRIX المرفقة.',
    'unavailable': 'خدمة Firebase غير متاحة حالياً. حاول مجدداً.'
  };
  return messages[error?.code] || error?.message || 'حدث خطأ غير متوقع.';
}

async function ensureProfile(user, displayName = '') {
  const ref = profileRef(user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return snap.data();
  const name = clean(displayName || user.displayName || user.email?.split('@')[0] || 'مستخدم SYRIX').slice(0, 60);
  const profile = {
    uid: user.uid,
    displayName: name,
    displayNameLower: name.toLocaleLowerCase(),
    alias: '',
    aliasLower: '',
    bio: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  await setDoc(ref, profile);
  return { ...profile, createdAt: new Date(), updatedAt: new Date() };
}

function watchAuth(callback) {
  if (authUnsubscribe) authUnsubscribe();
  authUnsubscribe = onAuthStateChanged(auth, async user => {
    try {
      const profile = user ? await ensureProfile(user) : null;
      callback({ user, profile, error: null });
    } catch (error) {
      callback({ user, profile: null, error });
    }
  });
  return () => { if (authUnsubscribe) authUnsubscribe(); authUnsubscribe = null; };
}

async function register(email, password, displayName) {
  const credential = await createUserWithEmailAndPassword(auth, clean(email).toLowerCase(), password);
  const name = clean(displayName).slice(0, 60);
  const profile = await ensureProfile(credential.user, name);
  if (name && profile.displayName !== name) await updateProfileName(credential.user.uid, name);
  return credential.user;
}
async function login(email, password) {
  const credential = await signInWithEmailAndPassword(auth, clean(email).toLowerCase(), password);
  await ensureProfile(credential.user);
  return credential.user;
}
const logout = () => signOut(auth);

function watchTyping(chatId, otherUid, callback, onError) {
  return onSnapshot(doc(db, 'chats', chatId, 'typing', otherUid), snap => {
    const data=snap.data() || {};
    const updated=data.updatedAt?.toMillis?.() || 0;
    callback(snap.exists() && data.isTyping === true && updated > 0 && Date.now() - updated < 8000);
  }, onError);
}
async function setTyping(uid, chatId, value) {
  await setDoc(doc(db, 'chats', chatId, 'typing', uid), { uid, isTyping: !!value, updatedAt: serverTimestamp() });
}

function watchChats(uid, callback, onError) {
  const q = query(collection(db, 'chats'), where('members', 'array-contains', uid));
  return onSnapshot(q, snap => {
    const rows = [];
    snap.forEach(d => rows.push({ id: d.id, ...d.data() }));
    rows.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
    callback(rows);
  }, onError);
}

async function searchUsers(uid, term) {
  const raw = clean(term).toLocaleLowerCase();
  const value = raw.startsWith('@') ? raw.slice(1) : raw;
  if (value.length < 2) return [];
  const q = query(collection(db, 'users'), where('displayNameLower', '>=', value), where('displayNameLower', '<=', value + '\uf8ff'), limit(25));
  const snap = await getDocs(q);
  const found = new Map();
  snap.forEach(d => { if (d.id !== uid) found.set(d.id, { uid: d.id, ...d.data() }); });
  // @handle performs an exact, private directory lookup; username claims cannot be listed.
  if (/^[a-z0-9_.]{3,30}$/.test(value)) {
    const claim = await getDoc(usernameRef(value));
    const targetUid = claim.exists() ? claim.data().uid : '';
    if (targetUid && targetUid !== uid && !found.has(targetUid)) {
      const target = await getUser(targetUid);
      if (target) found.set(targetUid, target);
    }
  }
  return [...found.values()].slice(0, 25);
}

async function ensureChat(myUid, myProfile, otherUid, otherProfile) {
  if (!myUid || !otherUid || myUid === otherUid) throw new Error('لا يمكن بدء محادثة مع هذا الحساب.');
  const members = [myUid, otherUid].sort();
  const id = members.join('__');
  const ref = chatRef(id);
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    if (snap.exists()) {
      const existing = snap.data();
      if (!Array.isArray(existing.members) || !existing.members.includes(myUid) || !existing.members.includes(otherUid)) {
        throw new Error('بيانات المحادثة غير متطابقة.');
      }
      return;
    }
    transaction.set(ref, {
      members,
      memberProfiles: {
        [myUid]: { displayName: clean(myProfile?.displayName || 'مستخدم'), alias: clean(myProfile?.alias || '') },
        [otherUid]: { displayName: clean(otherProfile?.displayName || 'مستخدم'), alias: clean(otherProfile?.alias || '') }
      },
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), lastMessage: '', lastMessageAt: serverTimestamp()
    });
  });
  return id;
}

function watchMessages(uid, chatId, callback, onError) {
  const q = query(messagesRef(chatId), orderBy('createdAt', 'asc'), limit(500));
  return onSnapshot(q, async snap => {
    const hiddenSnap = await getDocs(collection(db, 'users', uid, 'hiddenMessages'));
    const hidden = new Set();
    hiddenSnap.forEach(d => { if (d.data().chatId === chatId) hidden.add(d.data().messageId); });
    const rows = [];
    snap.forEach(d => { if (!hidden.has(d.id)) rows.push({ id: d.id, ...d.data() }); });
    callback(rows);
  }, onError);
}

async function sendMessage(uid, chatId, text, mode, replyTo = '', replyText = '') {
  const value = clean(text);
  if (!value || value.length > 4000) throw new Error('الرسالة فارغة أو تتجاوز 4000 حرف.');
  const batch = writeBatch(db);
  const message = doc(messagesRef(chatId));
  const chat = chatRef(chatId);
  const encoded = mode === 'morse' ? '[شفرة مورس] ' + value.slice(0, 90) : value.slice(0, 120);
  batch.set(message, {
    senderId: uid, text: value, mode: mode === 'morse' ? 'morse' : 'normal',
    ...(replyTo ? { replyTo: String(replyTo).slice(0, 150), replyText: clean(replyText).slice(0, 500) } : {}),
    createdAt: serverTimestamp()
  });
  batch.update(chat, { lastMessage: encoded, lastMessageAt: serverTimestamp(), lastSenderId: uid, updatedAt: serverTimestamp() });
  await batch.commit();
}

async function updateMessage(uid, chatId, messageId, text) {
  const value = clean(text);
  if (!value || value.length > 4000) throw new Error('نص الرسالة غير صالح.');
  await updateDoc(doc(messagesRef(chatId), messageId), { text: value, edited: true, editedAt: serverTimestamp() });
}
async function deleteMessage(chatId, messageId) {
  await deleteDoc(doc(messagesRef(chatId), messageId));
}
async function hideMessage(uid, chatId, messageId) {
  await setDoc(userSubRef(uid, 'hiddenMessages', `${chatId}_${messageId}`), { chatId, messageId, hiddenAt: serverTimestamp() });
}
async function pinMessage(uid, chatId, message) {
  await setDoc(userSubRef(uid, 'pins', chatId), {
    chatId, messageId: message.id, text: clean(message.text).slice(0, 4000), pinnedAt: serverTimestamp()
  });
}
async function unpinMessage(uid, chatId) { await deleteDoc(userSubRef(uid, 'pins', chatId)); }
async function getPinnedMessage(uid, chatId) {
  const snap = await getDoc(userSubRef(uid, 'pins', chatId));
  return snap.exists() ? snap.data() : null;
}
async function blockUser(uid, otherUid) {
  if (!otherUid) throw new Error('تعذر تحديد المستخدم.');
  await setDoc(userSubRef(uid, 'blocks', otherUid), { uid: otherUid, createdAt: serverTimestamp() });
}
async function unblockUser(uid, otherUid) {
  if (!otherUid) throw new Error('تعذر تحديد المستخدم.');
  await deleteDoc(userSubRef(uid, 'blocks', otherUid));
}
async function isBlocked(uid, otherUid) {
  if (!uid || !otherUid) return false;
  const snap = await getDoc(userSubRef(uid, 'blocks', otherUid));
  return snap.exists();
}
async function hideChat(uid, chatId) {
  await setDoc(userSubRef(uid, 'hiddenChats', chatId), { chatId, hiddenAt: serverTimestamp() });
}
async function clearConversationForMe(uid, chatId) {
  if (!uid || !chatId) throw new Error('تعذر تحديد المحادثة.');
  const snapshot = await getDocs(messagesRef(chatId));
  // Keep each atomic batch small: the Firestore rules validate membership and
  // existence of every message, and batched writes have a shared rules-access-call limit.
  for (let offset = 0; offset < snapshot.docs.length; offset += 10) {
    const batch = writeBatch(db);
    snapshot.docs.slice(offset, offset + 10).forEach(message => {
      batch.set(userSubRef(uid, 'hiddenMessages', `${chatId}_${message.id}`), {
        chatId, messageId: message.id, hiddenAt: serverTimestamp()
      });
    });
    await batch.commit();
  }
  await hideChat(uid, chatId);
  return snapshot.size;
}
async function unhideChat(uid, chatId) { await deleteDoc(userSubRef(uid, 'hiddenChats', chatId)); }
async function markChatRead(uid, chatId) {
  await setDoc(userSubRef(uid, 'readStates', chatId), { chatId, lastReadAt: serverTimestamp() });
}
async function getUnreadCount(uid, chatId) {
  const stateRef = userSubRef(uid, 'readStates', chatId);
  const state = await getDoc(stateRef);
  const q = query(messagesRef(chatId), orderBy('createdAt', 'desc'), limit(100));
  if (!state.exists()) {
    // One-time initialization: existing conversations may not have read-state records.
    // Mark their existing latest message as the baseline to avoid showing old history as unread.
    const latest = await getDocs(query(messagesRef(chatId), orderBy('createdAt', 'desc'), limit(1)));
    const baseline = latest.empty ? serverTimestamp() : (latest.docs[0].data().createdAt || serverTimestamp());
    await setDoc(stateRef, { chatId, lastReadAt: baseline });
    return 0;
  }
  const lastRead = state.data().lastReadAt?.toMillis?.() || 0;
  const snap = await getDocs(q);
  let count = 0;
  snap.forEach(d => { const m=d.data(); if (m.senderId !== uid && (m.createdAt?.toMillis?.() || 0) > lastRead) count++; });
  return count;
}
async function setReaction(uid, chatId, messageId, emoji) {
  const ref = doc(db, 'chats', chatId, 'messages', messageId, 'reactions', uid);
  if (!emoji) await deleteDoc(ref);
  else await setDoc(ref, { uid, emoji, updatedAt: serverTimestamp() });
}
async function getReaction(uid, chatId, messageId) {
  const snap = await getDoc(doc(db, 'chats', chatId, 'messages', messageId, 'reactions', uid));
  return snap.exists() ? snap.data().emoji : '';
}

async function deleteMyAccount(password) {
  const current = auth.currentUser;
  if (!current || !current.email) throw new Error('يجب تسجيل الدخول بالبريد الإلكتروني قبل حذف الحساب.');
  if (typeof password !== 'string' || password.length < 6) throw new Error('أدخل كلمة مرور الحساب للتأكيد.');
  // Re-authentication is required by Firebase before a sensitive account deletion.
  const credential = EmailAuthProvider.credential(current.email, password);
  await reauthenticateWithCredential(current, credential);

  const uid = current.uid;
  // Keep the other participant's conversation history, but anonymize the deleted account.
  const chatsSnapshot = await getDocs(query(collection(db, 'chats'), where('members', 'array-contains', uid)));
  for (const chatSnapshot of chatsSnapshot.docs) {
    const chatId = chatSnapshot.id;
    const chat = chatSnapshot.data();
    const members = Array.isArray(chat.members) ? chat.members : [];
    if (!members.includes(uid)) continue;
    try {
      await updateDoc(
        chatRef(chatId),
        new FieldPath('memberProfiles', uid, 'displayName'), 'حساب محذوف',
        new FieldPath('memberProfiles', uid, 'alias'), ''
      );
      // Remove this account's reactions while preserving both participants' messages.
      const messageSnapshot = await getDocs(collection(db, 'chats', chatId, 'messages'));
      for (let offset = 0; offset < messageSnapshot.docs.length; offset += 400) {
        const batch = writeBatch(db);
        messageSnapshot.docs.slice(offset, offset + 400).forEach(message => {
          batch.delete(doc(db, 'chats', chatId, 'messages', message.id, 'reactions', uid));
        });
        if (messageSnapshot.docs.length) await batch.commit();
      }
    } catch (error) {
      // If the chat profile map or owned reaction cleanup fails, stop before deleting Auth.
      throw new Error('تعذر تنظيف إحدى المحادثات. لم يُحذف الحساب. ' + friendlyError(error));
    }
    try { await deleteDoc(doc(db, 'chats', chatId, 'typing', uid)); } catch (_) {}
  }

  // Remove all known user-owned subcollection documents in bounded batches.
  const ownedCollections = ['blocks', 'pins', 'hiddenChats', 'hiddenMessages', 'readStates'];
  for (const subcollection of ownedCollections) {
    const snapshot = await getDocs(collection(db, 'users', uid, subcollection));
    for (let offset = 0; offset < snapshot.docs.length; offset += 400) {
      const batch = writeBatch(db);
      snapshot.docs.slice(offset, offset + 400).forEach(item => batch.delete(item.ref));
      await batch.commit();
    }
  }

  // Atomically release the latest username claim and remove the public profile.
  await runTransaction(db, async transaction => {
    const latestProfile = await transaction.get(profileRef(uid));
    if (latestProfile.exists()) {
      const latestHandle = clean(latestProfile.data().aliasLower || '').toLowerCase();
      if (latestHandle) {
        const claimRef = usernameRef(latestHandle);
        const claim = await transaction.get(claimRef);
        if (claim.exists() && claim.data().uid === uid) transaction.delete(claimRef);
      }
      transaction.delete(profileRef(uid));
    }
  });

  // Auth deletion is deliberately last, after Firestore cleanup succeeds.
  await deleteUser(current);
  return true;
}

async function updateProfileName(uid, displayName, alias = undefined) {
  const name = clean(displayName).slice(0, 60);
  if (name.length < 2) throw new Error('الاسم يجب أن يكون حرفين على الأقل.');
  if (alias === undefined) {
    await updateDoc(profileRef(uid), { displayName: name, displayNameLower: name.toLocaleLowerCase(), updatedAt: serverTimestamp() });
    return;
  }
  const handle = clean(alias).replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_.]{3,30}$/.test(handle)) throw new Error('اسم المستخدم يجب أن يكون 3-30 حرفاً إنجليزياً أو رقماً أو _ أو .');
  await runTransaction(db, async transaction => {
    const profileSnapshot = await transaction.get(profileRef(uid));
    if (!profileSnapshot.exists()) throw new Error('تعذر العثور على الملف الشخصي.');
    const oldHandle = clean(profileSnapshot.data().aliasLower || '').toLowerCase();
    const newClaimRef = usernameRef(handle);
    const newClaimSnapshot = await transaction.get(newClaimRef);
    const oldClaimRef = oldHandle && oldHandle !== handle ? usernameRef(oldHandle) : null;
    const oldClaimSnapshot = oldClaimRef ? await transaction.get(oldClaimRef) : null;
    if (newClaimSnapshot?.exists() && newClaimSnapshot.data().uid !== uid) {
      throw new Error('اسم المستخدم مستخدم بالفعل. اختر اسماً آخر.');
    }
    if (oldClaimSnapshot?.exists() && oldClaimSnapshot.data().uid === uid) transaction.delete(oldClaimRef);
    if (!newClaimSnapshot?.exists()) transaction.set(newClaimRef, { uid, createdAt: serverTimestamp() });
    transaction.update(profileRef(uid), {
      displayName: name,
      displayNameLower: name.toLocaleLowerCase(),
      alias: handle,
      aliasLower: handle,
      updatedAt: serverTimestamp()
    });
  });
}
async function getUser(uid) {
  const snap = await getDoc(profileRef(uid));
  return snap.exists() ? { uid, ...snap.data() } : null;
}
async function getHiddenChats(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'hiddenChats'));
  return new Set(snap.docs.map(d => d.id));
}

window.SYRIXFirebase = {
  auth, db, friendlyError, watchAuth, register, login, logout, watchChats, watchTyping, setTyping, searchUsers,
  ensureChat, watchMessages, sendMessage, updateMessage, deleteMessage, hideMessage,
  pinMessage, unpinMessage, getPinnedMessage, blockUser, unblockUser, isBlocked,
  hideChat, clearConversationForMe, unhideChat, markChatRead, getUnreadCount, setReaction, getReaction, updateProfileName, deleteMyAccount, getUser, getHiddenChats
};
window.dispatchEvent(new CustomEvent('syrix-firebase-ready'));
