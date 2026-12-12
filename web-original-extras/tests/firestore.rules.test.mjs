import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing';
import {
  doc, setDoc, getDoc, updateDoc, collection, writeBatch,
  serverTimestamp, deleteDoc
} from 'firebase/firestore';

const projectId = 'demo-syrix-rules';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
  });
});

after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const uid of ['alice', 'bob', 'mallory']) {
      const displayName = uid[0].toUpperCase() + uid.slice(1);
      await setDoc(doc(db, 'users', uid), {
        uid, displayName, displayNameLower: displayName.toLowerCase(), alias: '', aliasLower: '',
        bio: '', createdAt: new Date(), updatedAt: new Date()
      });
    }
  });
});

async function createChatAsAlice() {
  const db = env.authenticatedContext('alice').firestore();
  const chatId = 'alice__bob';
  await assertSucceeds(setDoc(doc(db, 'chats', chatId), {
    members: ['alice', 'bob'],
    memberProfiles: {
      alice: { displayName: 'Alice', alias: '' },
      bob: { displayName: 'Bob', alias: '' }
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessage: '',
    lastMessageAt: serverTimestamp()
  }));
  return chatId;
}

test('only members can read a personal chat', async () => {
  const chatId = await createChatAsAlice();
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  const mallory = env.authenticatedContext('mallory').firestore();
  await assertSucceeds(getDoc(doc(alice, 'chats', chatId)));
  await assertSucceeds(getDoc(doc(bob, 'chats', chatId)));
  await assertFails(getDoc(doc(mallory, 'chats', chatId)));
});

test('sender can create and edit own message, other member cannot edit it', async () => {
  const chatId = await createChatAsAlice();
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  const batch = writeBatch(alice);
  const messageRef = doc(collection(alice, 'chats', chatId, 'messages'));
  batch.set(messageRef, {
    senderId: 'alice', text: 'hello', mode: 'normal', createdAt: serverTimestamp()
  });
  batch.update(doc(alice, 'chats', chatId), {
    lastMessage: 'hello', lastMessageAt: serverTimestamp(),
    lastSenderId: 'alice', updatedAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  await assertSucceeds(updateDoc(messageRef, {
    text: 'edited', edited: true, editedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(bob, 'chats', chatId, 'messages', messageRef.id), {
    text: 'hacked', edited: true, editedAt: serverTimestamp()
  }));
});

test('blocking prevents new messages from either participant', async () => {
  const chatId = await createChatAsAlice();
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  await assertSucceeds(setDoc(doc(alice, 'users', 'alice', 'blocks', 'bob'), {
    uid: 'bob', createdAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(bob, 'chats', chatId, 'messages', 'blocked-message'), {
    senderId: 'bob', text: 'blocked', mode: 'normal', createdAt: serverTimestamp()
  }));
});

test('member can anonymize only their own member profile', async () => {
  const chatId = await createChatAsAlice();
  const alice = env.authenticatedContext('alice').firestore();
  await assertSucceeds(updateDoc(doc(alice, 'chats', chatId), {
    'memberProfiles.alice.displayName': 'حساب محذوف',
    'memberProfiles.alice.alias': ''
  }));
  const bob = env.authenticatedContext('bob').firestore();
  const snap = await getDoc(doc(bob, 'chats', chatId));
  assert.equal(snap.data().memberProfiles.alice.displayName, 'حساب محذوف');
  assert.equal(snap.data().memberProfiles.bob.displayName, 'Bob');
});

test('user cannot claim an already owned username', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  const batch = writeBatch(alice);
  batch.set(doc(alice, 'usernames', 'alice_handle'), { uid: 'alice', createdAt: serverTimestamp() });
  batch.update(doc(alice, 'users', 'alice'), {
    alias: 'alice_handle', aliasLower: 'alice_handle', updatedAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  const attempt = writeBatch(bob);
  attempt.set(doc(bob, 'usernames', 'alice_handle'), { uid: 'bob', createdAt: serverTimestamp() });
  attempt.update(doc(bob, 'users', 'bob'), {
    alias: 'alice_handle', aliasLower: 'alice_handle', updatedAt: serverTimestamp()
  });
  await assertFails(attempt.commit());
});


test('owner can release username and delete own profile atomically', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  const seed = writeBatch(alice);
  seed.set(doc(alice, 'usernames', 'alice_handle'), { uid: 'alice', createdAt: serverTimestamp() });
  seed.update(doc(alice, 'users', 'alice'), {
    alias: 'alice_handle', aliasLower: 'alice_handle', updatedAt: serverTimestamp()
  });
  await assertSucceeds(seed.commit());

  const cleanup = writeBatch(alice);
  cleanup.delete(doc(alice, 'usernames', 'alice_handle'));
  cleanup.delete(doc(alice, 'users', 'alice'));
  await assertSucceeds(cleanup.commit());
});


test('chat creation rejects forged cached profile data', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  await assertFails(setDoc(doc(alice, 'chats', 'alice__bob'), {
    members: ['alice', 'bob'],
    memberProfiles: {
      alice: { displayName: 'Alice', alias: '' },
      bob: { displayName: 'Impersonated Bob', alias: '' }
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessage: '',
    lastMessageAt: serverTimestamp()
  }));
});

test('a non-member cannot create a chat between other users', async () => {
  const mallory = env.authenticatedContext('mallory').firestore();
  await assertFails(setDoc(doc(mallory, 'chats', 'alice__bob'), {
    members: ['alice', 'bob'],
    memberProfiles: {
      alice: { displayName: 'Alice', alias: '' },
      bob: { displayName: 'Bob', alias: '' }
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessage: '',
    lastMessageAt: serverTimestamp()
  }));
});

test('reply target must exist in the same chat', async () => {
  const chatId = await createChatAsAlice();
  const alice = env.authenticatedContext('alice').firestore();
  const batch = writeBatch(alice);
  const messageRef = doc(collection(alice, 'chats', chatId, 'messages'));
  batch.set(messageRef, {
    senderId: 'alice', text: 'reply', mode: 'normal',
    replyTo: 'missing-message', replyText: 'forged quote', createdAt: serverTimestamp()
  });
  batch.update(doc(alice, 'chats', chatId), {
    lastMessage: 'reply', lastMessageAt: serverTimestamp(),
    lastSenderId: 'alice', updatedAt: serverTimestamp()
  });
  await assertFails(batch.commit());
});

test('blocking prevents editing an existing message', async () => {
  const chatId = await createChatAsAlice();
  const bob = env.authenticatedContext('bob').firestore();
  const alice = env.authenticatedContext('alice').firestore();
  const messageRef = doc(bob, 'chats', chatId, 'messages', 'bob-message');
  await assertSucceeds(setDoc(messageRef, {
    senderId: 'bob', text: 'before block', mode: 'normal', createdAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(doc(alice, 'users', 'alice', 'blocks', 'bob'), {
    uid: 'bob', createdAt: serverTimestamp()
  }));
  await assertFails(updateDoc(messageRef, {
    text: 'edited after block', edited: true, editedAt: serverTimestamp()
  }));
});

test('a user cannot block themselves or a missing user', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  await assertFails(setDoc(doc(alice, 'users', 'alice', 'blocks', 'alice'), {
    uid: 'alice', createdAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(alice, 'users', 'alice', 'blocks', 'ghost'), {
    uid: 'ghost', createdAt: serverTimestamp()
  }));
});

test('member can hide a batch of ten existing messages within rules limits', async () => {
  const chatId = await createChatAsAlice();
  const bob = env.authenticatedContext('bob').firestore();
  const alice = env.authenticatedContext('alice').firestore();

  const seed = writeBatch(bob);
  for (let i = 0; i < 10; i++) {
    seed.set(doc(bob, 'chats', chatId, 'messages', `batch-message-${i}`), {
      senderId: 'bob', text: `message ${i}`, mode: 'normal', createdAt: serverTimestamp()
    });
  }
  await assertSucceeds(seed.commit());

  const hideBatch = writeBatch(alice);
  for (let i = 0; i < 10; i++) {
    hideBatch.set(doc(alice, 'users', 'alice', 'hiddenMessages', `${chatId}_batch-message-${i}`), {
      chatId, messageId: `batch-message-${i}`, hiddenAt: serverTimestamp()
    });
  }
  await assertSucceeds(hideBatch.commit());
});

test('cannot pin a message that does not exist', async () => {
  const chatId = await createChatAsAlice();
  const alice = env.authenticatedContext('alice').firestore();
  await assertFails(setDoc(doc(alice, 'users', 'alice', 'pins', chatId), {
    chatId, messageId: 'missing-message', text: 'fake pin', pinnedAt: serverTimestamp()
  }));
});

test('cannot send a message after the other member profile has been deleted', async () => {
  const chatId = await createChatAsAlice();
  await env.withSecurityRulesDisabled(async context => {
    await deleteDoc(doc(context.firestore(), 'users', 'bob'));
  });
  const alice = env.authenticatedContext('alice').firestore();
  const batch = writeBatch(alice);
  const messageRef = doc(collection(alice, 'chats', chatId, 'messages'));
  batch.set(messageRef, {
    senderId: 'alice', text: 'hello after deletion', mode: 'normal', createdAt: serverTimestamp()
  });
  batch.update(doc(alice, 'chats', chatId), {
    lastMessage: 'hello after deletion', lastMessageAt: serverTimestamp(),
    lastSenderId: 'alice', updatedAt: serverTimestamp()
  });
  await assertFails(batch.commit());
});

test('member can hide an existing message only in their own account', async () => {
  const chatId = await createChatAsAlice();
  const bob = env.authenticatedContext('bob').firestore();
  const alice = env.authenticatedContext('alice').firestore();
  await assertSucceeds(setDoc(doc(bob, 'chats', chatId, 'messages', 'message-to-hide'), {
    senderId: 'bob', text: 'private history', mode: 'normal', createdAt: serverTimestamp()
  }));
  await assertSucceeds(setDoc(doc(alice, 'users', 'alice', 'hiddenMessages', `${chatId}_message-to-hide`), {
    chatId, messageId: 'message-to-hide', hiddenAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(alice, 'users', 'alice', 'hiddenMessages', `${chatId}_missing`), {
    chatId, messageId: 'missing', hiddenAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(bob, 'users', 'alice', 'hiddenMessages', `${chatId}_message-to-hide`), {
    chatId, messageId: 'message-to-hide', hiddenAt: serverTimestamp()
  }));
});

