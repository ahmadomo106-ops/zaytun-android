/* SYRIX Firebase bridge. This classic script intentionally shares the app's global lexical scope. */
(function () {
  let api = null, user = null, profile = null;
  let chatUnsubscribe = null, messageUnsubscribe = null, typingUnsubscribe = null;
  let typingTimer = null;
  let activeChatId = null, activeOtherUid = null;
  let hiddenChats = new Set(), blockedByMe = false, blockedMe = false;
  let currentMessages = new Map();
  let pinnedMessageId = null;
  let lastSearch = '';
  let firstChatSnapshot = true;
  const knownChatTimes = new Map();

  const $ = id => document.getElementById(id);
  const text = (value, fallback = '') => String(value ?? fallback);
  const toast = message => typeof showToast === 'function' ? showToast(message) : alert(message);
  const profileName = p => text(p?.displayName || 'مستخدم SYRIX');
  const initials = name => [...profileName({displayName:name})][0] || 'S';
  const escapeHtml = value => text(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const err = e => toast(api?.friendlyError(e) || e?.message || 'حدث خطأ.');

  function updateAuthNote() {
    const note = document.querySelector('#screen-auth .note');
    if (note) note.textContent = 'حسابات SYRIX حقيقية ومرتبطة بخدمة Firebase. لا تحفظ كلمات المرور داخل هذا الجهاز.';
  }
  function showAuth() {
    if (typingTimer) { clearTimeout(typingTimer); typingTimer=null; }
    if (user && activeChatId && api) api.setTyping(user.uid,activeChatId,false).catch(()=>{});
    user=null; profile=null; blockedByMe=false; blockedMe=false;
    if (chatUnsubscribe) { chatUnsubscribe(); chatUnsubscribe = null; }
    if (messageUnsubscribe) { messageUnsubscribe(); messageUnsubscribe = null; }
    if (typingUnsubscribe) { typingUnsubscribe(); typingUnsubscribe = null; }
    activeChatId = activeOtherUid = null;
    knownChatTimes.clear(); firstChatSnapshot=true;
    currentMessages.clear();
    if (typeof currentAccountEmail !== 'undefined') currentAccountEmail = '';
    if (typeof myProfile !== 'undefined') myProfile = {name:'مستخدم SYRIX',username:'syrix_user',email:''};
    if ($('chatList')) $('chatList').innerHTML = '<div class="empty">سجّل الدخول لعرض محادثاتك</div>';
    if ($('messages')) $('messages').innerHTML = '';
    if ($('screen-auth')) showScreen('auth');
    setAuth('login');
  }
  function applyProfile(u, p) {
    user = u; profile = p || {};
    knownChatTimes.clear(); firstChatSnapshot=true;
    currentAccountEmail = u.email || '';
    myProfile = {
      name: profileName(profile),
      username: text(profile.alias || (u.email || 'syrix_user').split('@')[0]).replace(/^@/,''),
      email: u.email || ''
    };
    localStorage.setItem('syrix-my-profile', JSON.stringify(myProfile));
    renderMyProfile();
    const editEmail = $('editEmail'); if (editEmail) editEmail.value = u.email || '';
    updateAuthNote();
    showScreen('chats');
    subscribeChats();
  }
  async function handleAuthState(detail) {
    if (detail.error) { err(detail.error); return; }
    if (!detail.user) { showAuth(); return; }
    applyProfile(detail.user, detail.profile);
  }
  function renderChatList(rows) {
    rows.forEach(c => {
      const currentAt=c.lastMessageAt?.toMillis?.() || c.updatedAt?.toMillis?.() || 0;
      const previousAt=knownChatTimes.get(c.id) || 0;
      if(!firstChatSnapshot && previousAt && currentAt>previousAt && c.lastSenderId && c.lastSenderId!==user.uid && activeChatId!==c.id && document.visibilityState==='hidden') {
        const otherUid=(c.members||[]).find(id=>id!==user.uid);
        const name=profileName(c.memberProfiles?.[otherUid] || {});
        if(typeof notifyIncomingMessage==='function') notifyIncomingMessage({name,handle:'@'+name.toLowerCase().replace(/\s+/g,'_')},c.lastMessage || 'رسالة جديدة');
      }
      knownChatTimes.set(c.id,currentAt);
    });
    firstChatSnapshot = false;
    const root = $('chatList'); if (!root) return;
    const visible = rows.filter(c => !hiddenChats.has(c.id));
    if (!visible.length) {
      root.innerHTML = '<div class="empty">لا توجد محادثات بعد. ابحث عن شخص وابدأ محادثة جديدة.</div>';
      updateChatCount(); updateUnreadNavBadge(); return;
    }
    root.replaceChildren();
    visible.forEach(c => {
      const otherUid = (c.members || []).find(id => id !== user.uid);
      const other = c.memberProfiles?.[otherUid] || {};
      const name = profileName(other);
      const row = document.createElement('div');
      row.className = 'chat-item';
      row.dataset.uid = otherUid || '';
      row.dataset.chatId = c.id;
      row.dataset.contact = '@' + text(other.alias || name.toLowerCase().replace(/\s+/g,'_'));
      row.dataset.email = '';
      row.dataset.unread = '0';
      row.innerHTML = '<div class="avatar"></div><div class="chat-content"><div class="chat-line"><span class="chat-name"></span><span class="chat-time"></span></div><div class="chat-preview"></div></div>';
      row.querySelector('.avatar').textContent = initials(name);
      row.querySelector('.chat-name').textContent = name;
      row.querySelector('.chat-time').textContent = c.lastMessageAt?.toDate ? c.lastMessageAt.toDate().toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'}) : '';
      row.querySelector('.chat-preview').textContent = c.lastMessage || 'ابدأ المحادثة';
      api.getUser(otherUid).then(latest => {
        if(!latest) return;
        const liveRow=[...root.querySelectorAll('.chat-item')].find(x=>x.dataset.chatId===c.id);
        if(liveRow){
          const liveName=profileName(latest);
          liveRow.querySelector('.chat-name').textContent=liveName;
          liveRow.querySelector('.avatar').textContent=initials(liveName);
          liveRow.dataset.contact='@'+text(latest.alias || liveName.toLowerCase().replace(/\s+/g,'_'));
        }
      }).catch(()=>{});
      row.onclick = () => openFirebaseChat({chatId:c.id, uid:otherUid, name, alias:other.alias || '', email:''});
      row.oncontextmenu = event => { event.preventDefault(); if (typeof showChatItemMenu === 'function') showChatItemMenu(row,event.clientX,event.clientY); };
      row.onpointerdown = event => { if (typeof beginChatItemPress === 'function') beginChatItemPress(event,row); };
      row.onpointerup = row.onpointercancel = row.onpointermove = () => { if (typeof cancelChatItemPress === 'function') cancelChatItemPress(); };
      root.appendChild(row);
    });
    bindChatItems();
    [...root.querySelectorAll('.chat-item')].forEach(row => {
      row.onclick = () => openFirebaseChat({chatId:row.dataset.chatId,uid:row.dataset.uid,name:row.querySelector('.chat-name')?.textContent || 'مستخدم',alias:(row.dataset.contact || '').replace(/^@/,'')});
    });
    updateChatCount(); updateUnreadNavBadge();
    visible.forEach(async c => {
      try {
        const count = await api.getUnreadCount(user.uid,c.id);
        const row=[...root.querySelectorAll('.chat-item')].find(x=>x.dataset.chatId===c.id);
        if(!row) return;
        row.dataset.unread=String(count);
        let badge=row.querySelector('.unread');
        if(count>0){ if(!badge){badge=document.createElement('span');badge.className='unread';row.appendChild(badge);} badge.textContent=count>99?'99+':String(count); }
        else badge?.remove();
        updateUnreadNavBadge();
      } catch(_) {}
    });
  }
  async function subscribeChats() {
    if (!user || !api) return;
    if (chatUnsubscribe) chatUnsubscribe();
    try { hiddenChats = await api.getHiddenChats(user.uid); } catch (e) { hiddenChats = new Set(); }
    chatUnsubscribe = api.watchChats(user.uid, renderChatList, err);
  }
  function renderFirebaseMessage(message) {
    const row = document.createElement('div');
    row.className = 'message-row ' + (message.senderId === user.uid ? 'mine' : 'theirs');
    if (message.id === pinnedMessageId) row.classList.add('pinned');
    row.dataset.messageId = message.id;
    row.dataset.edited = message.edited ? 'true' : 'false';
    if (message.replyTo) row.dataset.replyTo = message.replyTo;
    const bubble = document.createElement('div'); bubble.className = 'bubble';
    if (message.replyTo) {
      const quote = document.createElement('div'); quote.className = 'message-reply-quote'; quote.dataset.replyTo = message.replyTo;
      const label = document.createElement('strong'); label.textContent = v34Text('رد على رسالة','Bersiva peyamekê');
      const excerpt = document.createElement('span'); excerpt.textContent = message.replyText || v34Text('رسالة','Peyam');
      quote.append(label,excerpt); quote.addEventListener('click',()=>jumpToRepliedMessage(message.replyTo)); bubble.appendChild(quote);
    }
    if (message.mode === 'morse') {
      const code = document.createElement('div'); code.className = 'morse-code';
      const encoded = encodeSyrixMorse(message.text || ''); code.textContent = encoded.code || message.text || ''; bubble.appendChild(code);
      const decode = document.createElement('button'); decode.type = 'button'; decode.className = 'morse-decode-btn';
      decode.textContent = v34Text('فك الشفرة','Şîfre veke'); decode.dataset.original = encodeURIComponent(message.text || ''); decode.onclick = function(){ decodeMorseMessage(this); }; bubble.appendChild(decode);
      row.dataset.morse = 'true'; row.dataset.morseLanguage = encoded.language || 'ar';
    } else bubble.appendChild(document.createTextNode(message.text || ''));
    const meta = document.createElement('div'); meta.className = 'message-meta';
    const date = message.createdAt?.toDate ? message.createdAt.toDate() : new Date();
    meta.append(document.createTextNode(date.toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'})));
    if (message.edited) { const edited=document.createElement('span'); edited.className='message-edited'; edited.textContent=v34Text('تم التعديل','Hat guhertin'); meta.append(edited); }
    if(message.senderId===user.uid){
      const status=document.createElement('span'); status.className='delivery-status sent'; status.textContent='✓'; status.title='تم الإرسال'; status.setAttribute('aria-label','تم الإرسال'); meta.append(status);
    }
    bubble.appendChild(meta); row.appendChild(bubble);
    if (message.pinnedBy?.includes?.(user.uid)) row.classList.add('pinned');
    return row;
  }
  function renderMessages(rows) {
    currentMessages = new Map(rows.map(m => [m.id,m]));
    if(user && activeChatId) api.markChatRead(user.uid,activeChatId).then(()=>{ const chatRow=[...document.querySelectorAll('#chatList .chat-item')].find(x=>x.dataset.chatId===activeChatId); if(chatRow){chatRow.dataset.unread='0';chatRow.querySelector('.unread')?.remove();updateUnreadNavBadge();} }).catch(()=>{});
    const root = $('messages'); if (!root) return;
    root.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('div'); empty.className='date-label'; empty.textContent='ابدأ محادثتك الآن'; root.appendChild(empty);
    } else rows.forEach(m => root.appendChild(renderFirebaseMessage(m)));
    if (typeof ensureMessageIds === 'function') ensureMessageIds();
    rows.forEach(async m => {
      try {
        const emoji=await api.getReaction(user.uid,activeChatId,m.id);
        if(!emoji) return;
        const row=[...root.querySelectorAll('.message-row')].find(x=>x.dataset.messageId===m.id);
        if(row){ row.dataset.reaction=emoji; const chip=row.querySelector('.message-reaction-chip'); if(chip){chip.textContent=emoji;chip.hidden=false;} }
      } catch(_) {}
    });
    if (typeof updatePinnedBar === 'function') updatePinnedBar();
    root.scrollTop = root.scrollHeight;
  }
  async function openFirebaseChat(info) {
    if (!user || !info?.chatId || !info?.uid) return;
    activeChatId = info.chatId; activeOtherUid = info.uid; pinnedMessageId = null;
    activeContact = {name:info.name,letter:initials(info.name),handle:'@'+text(info.alias || info.name.toLowerCase().replace(/\s+/g,'_')),email:'',uid:info.uid,chatId:info.chatId};
    $('chatName').textContent = info.name; $('chatAvatar').textContent = initials(info.name); $('chatAvatar').classList.remove('online');
    $('messages').innerHTML = '<div class="date-label">جارٍ تحميل الرسائل…</div>';
    $('messageInput').value = ''; cancelMessageReply?.();
    showScreen('chat');
    if (messageUnsubscribe) messageUnsubscribe();
    if (typingUnsubscribe) typingUnsubscribe();
    typingUnsubscribe = api.watchTyping(activeChatId,activeOtherUid,setRemoteTyping,err);
    messageUnsubscribe = api.watchMessages(user.uid, activeChatId, renderMessages, err);
    api.markChatRead(user.uid,activeChatId).catch(()=>{});
    try {
      const [mine, theirs, pinned] = await Promise.all([api.isBlocked(user.uid,info.uid),api.isBlocked(info.uid,user.uid),api.getPinnedMessage(user.uid,info.chatId)]);
      blockedByMe=mine; blockedMe=theirs;
      updateContactSafetyUI();
      if (pinned) {
        pinnedMessageId = pinned.messageId;
        const row=[...document.querySelectorAll('#messages .message-row')].find(x=>x.dataset.messageId===pinnedMessageId);
        row?.classList.add('pinned');
        const bar=$('pinnedBar'); if(bar){bar.classList.add('show');$('pinnedBarText').textContent='📌 '+(pinned.text||'رسالة مثبتة');}
        if(typeof updatePinnedBar==='function') updatePinnedBar();
      } else { $('pinnedBar')?.classList.remove('show'); if(typeof updatePinnedBar==='function') updatePinnedBar(); }
    } catch (e) { blockedByMe=false; blockedMe=false; updateContactSafetyUI(); }
    try {
      const other = await api.getUser(info.uid);
      if (other) {
        $('contactProfileName').textContent=profileName(other);
        $('contactProfileNameDetail').textContent=profileName(other);
        $('contactProfileHandle').textContent='@'+text(other.alias || 'user');
        $('contactProfileHandleDetail').textContent='@'+text(other.alias || 'user');
        $('contactProfileEmail').textContent='غير متاح للعرض';
    $('contactProfileStatus').textContent='غير متصل';
      }
    } catch (_) {}
  }
  function requireActiveChat() { if (!user || !activeChatId) throw new Error('افتح محادثة أولاً.'); }

  window.addEventListener('syrix-firebase-ready', () => {
    api = window.SYRIXFirebase;
    updateAuthNote();
    api.watchAuth(handleAuthState);
  }, { once:true });

  window.submitAuth = async function () {
    if (!api) return toast('جاري تجهيز الاتصال الآمن. حاول بعد لحظات.');
    const mode = $('registerTab').classList.contains('active') ? 'register' : 'login';
    const email = $('authEmail').value.trim(); const password = $('authPassword').value;
    const name = $('displayName').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('أدخل بريداً إلكترونياً صالحاً.');
    if (password.length < 6) return toast('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
    if (mode === 'register' && name.length < 2) return toast('أدخل الاسم والكنية (حرفان على الأقل).');
    const button=$('authButton'); button.disabled=true; button.textContent='يرجى الانتظار…';
    try {
      if (mode === 'register') await api.register(email,password,name);
      else await api.login(email,password);
      $('authPassword').value='';
    } catch (e) { err(e); }
    finally { button.disabled=false; setAuth(mode); }
  };

  window.openChat = function(name, letter, clearHistory=false, handle=null, email=null, uid=null, chatId=null) {
    if (uid && chatId) return openFirebaseChat({name,uid,chatId,alias:handle});
    const row = [...document.querySelectorAll('#chatList .chat-item')].find(x => x.querySelector('.chat-name')?.textContent === name);
    if (row?.dataset.uid && row?.dataset.chatId) return openFirebaseChat({name,uid:row.dataset.uid,chatId:row.dataset.chatId,alias:handle});
    toast('هذه المحادثة غير مرتبطة بحساب حقيقي. ابحث عن المستخدم لبدء محادثة.');
  };

  window.sendMessage = async function () {
    try {
      requireActiveChat();
      if (blockedByMe || blockedMe) return toast('لا يمكن إرسال الرسائل بسبب الحظر.');
      const input=$('messageInput'), value=input.value.trim(); if(!value) return;
      if (value.length>4000) return toast('الرسالة طويلة جداً (الحد 4000 حرف).');
      let body=value, mode='normal';
      if (morseSendMode) {
        const encoded=encodeSyrixMorse(value);
        if (encoded.error) return toast('الحرف «'+encoded.error+'» غير موجود في جدول مورس الحالي.');
        mode='morse';
      }
      const replyId=activeReplyTarget?.dataset?.messageId || '';
      const replyText=activeReplyTarget ? getMessagePlainText(activeReplyTarget) : '';
      await api.sendMessage(user.uid,activeChatId,body,mode,replyId,replyText);
      api.setTyping(user.uid,activeChatId,false).catch(()=>{});
      input.value=''; cancelMessageReply(); updateSyrixTypingIndicator();
    } catch (e) { err(e); }
  };

  window.searchFriends = async function () {
    if(!user) return;
    const input=$('friendSearch'), term=input.value.trim(); const root=$('peopleSearchResults');
    root.style.display=term?'flex':'none';
    if(term.length<2){root.replaceChildren();return;}
    lastSearch=term;
    try {
      const users=await api.searchUsers(user.uid,term);
      if(lastSearch!==term) return;
      root.replaceChildren();
      users.forEach(p=>{
        const name=profileName(p), row=document.createElement('div'); row.className='person-row'; row.dataset.name=name; row.dataset.uid=p.uid;
        row.innerHTML='<div class="avatar"></div><div class="person-info"><div class="person-name"></div><div class="handle"></div></div><button class="secondary" type="button">إضافة</button>';
        row.querySelector('.avatar').textContent=initials(name); row.querySelector('.person-name').textContent=name;
        row.querySelector('.handle').textContent='@'+text(p.alias || 'user');
        row.querySelector('button').onclick=async()=>{
          try { const id=await api.ensureChat(user.uid,profile,p.uid,p); await api.unhideChat(user.uid,id); hiddenChats.delete(id); await subscribeChats(); await openFirebaseChat({chatId:id,uid:p.uid,name,alias:p.alias}); }
          catch(e){err(e);}
        };
        root.appendChild(row);
      });
      if(!users.length) root.innerHTML='<div class="empty">لم نعثر على مستخدم بهذا الاسم.</div>';
    } catch(e){err(e);}
  };

  window.saveEditProfile = async function () {
    const name=$('editFullName').value.trim(), alias=$('editUsername').value.trim().replace(/^@/,'').toLowerCase(), email=$('editEmail').value.trim();
    if(name.length<2 || name.length>60) return toast('الاسم يجب أن يكون بين حرفين و60 حرفاً.');
    if(!/^[A-Za-z0-9_.]{3,30}$/.test(alias)) return toast('اسم المستخدم يجب أن يكون 3-30 حرفاً إنجليزياً أو رقماً أو _ أو .');
    if(email.toLowerCase() !== (user.email||'').toLowerCase()) return toast('لا يمكن تغيير البريد من هذه الشاشة.');
    try {
      await api.updateProfileName(user.uid,name,alias);
      profile={...profile,displayName:name,displayNameLower:name.toLowerCase(),alias,aliasLower:alias.toLowerCase()};
      myProfile={name,username:alias,email:user.email||''}; renderMyProfile(); closeEditProfile();
      toast('تم حفظ بيانات الملف الشخصي.');
      if(chatUnsubscribe) await subscribeChats();
    } catch(e){err(e);}
  };

  window.confirmLogout = async function () {
    closeLogoutConfirm();
    try { await api.logout(); } catch(e){err(e);}
  };
  window.openDeleteAccountConfirm = function () {
    $('deleteAccountTitle').textContent='حذف الحساب نهائياً';
    $('deleteAccountMessage').textContent='سيتم حذف ملفك الشخصي واسم المستخدم وبياناتك الخاصة. ستبقى الرسائل التي أرسلتها ظاهرة للطرف الآخر مع إخفاء اسمك واستبداله بـ «حساب محذوف». لا يمكن التراجع عن العملية.';
    $('deleteAccountCancel').textContent='إلغاء';
    $('deleteAccountButton').style.display='';
    $('deleteAccountConfirm').classList.add('open');
  };
  window.confirmDeleteAccount = async function () {
    if (!user || !api) return toast('يجب تسجيل الدخول أولاً.');
    const password = window.prompt('للتأكيد، أدخل كلمة مرور حسابك. لن يتم حفظها.');
    if (password === null) return;
    const button = $('deleteAccountButton');
    if (button) { button.disabled = true; button.textContent = 'جارٍ حذف الحساب…'; }
    try {
      await api.deleteMyAccount(password);
      localStorage.removeItem('syrix-my-profile');
      currentAccountEmail = '';
      closeDeleteAccountConfirm();
      toast('تم حذف الحساب وبياناته الشخصية.');
    } catch (e) {
      err(e);
    } finally {
      if (button) { button.disabled = false; button.textContent = 'حذف الحساب'; }
    }
  };

  window.persistCurrentAccount = function () { /* Firebase is the source of truth; do not snapshot private chats into localStorage. */ };
  const originalTypingUpdate = window.updateSyrixTypingIndicator;
  window.updateSyrixTypingIndicator = function () {
    if (typeof originalTypingUpdate === 'function') originalTypingUpdate();
    if (!user || !activeChatId || !api) return;
    const hasText = !!$('messageInput')?.value.trim();
    const targetUid=user.uid, targetChat=activeChatId;
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      if(!user || user.uid!==targetUid || activeChatId!==targetChat) return;
      api.setTyping(targetUid,targetChat,hasText).catch(()=>{});
      if (hasText) typingTimer = setTimeout(() => { if(user?.uid===targetUid) api.setTyping(targetUid,targetChat,false).catch(()=>{}); }, 2600);
    }, 450);
  };
  const originalShowScreen = window.showScreen;
  window.showScreen = function(name) {
    if (!['chat','contact-profile'].includes(name)) {
      if(typingTimer){clearTimeout(typingTimer);typingTimer=null;}
      if(user && activeChatId && api) api.setTyping(user.uid,activeChatId,false).catch(()=>{});
      if (typingUnsubscribe) { typingUnsubscribe(); typingUnsubscribe = null; }
      if (messageUnsubscribe) { messageUnsubscribe(); messageUnsubscribe = null; }
      activeChatId = activeOtherUid = null;
    } else if (name === 'chat' && user && activeChatId && api && !typingUnsubscribe) {
      typingUnsubscribe = api.watchTyping(activeChatId,activeOtherUid,setRemoteTyping,err);
    }
    if (typeof originalShowScreen === 'function') originalShowScreen(name);
  };
  window.renderKnownSearchContacts = function () { const box=$('peopleSearchResults'); if(box) box.replaceChildren(); };
  window.restoreAccount = function () { /* Legacy local demo snapshots are intentionally not restored. */ };

  window.confirmBlockContact = async function () {
    if(!activeOtherUid) return toast('تعذر تحديد المستخدم.');
    try { await api.blockUser(user.uid,activeOtherUid); blockedByMe=true; closeBlockConfirm(); updateContactSafetyUI(); toast('تم حظر المستخدم.'); }
    catch(e){err(e);}
  };
  window.unblockActiveContact = async function () {
    if(!activeOtherUid) return;
    try { await api.unblockUser(user.uid,activeOtherUid); blockedByMe=false; updateContactSafetyUI(); toast('تم إلغاء الحظر.'); }
    catch(e){err(e);}
  };
  window.isActiveContactBlocked = function () { return blockedByMe || blockedMe; };
  window.updateContactSafetyUI = function () {
    const blocked=blockedByMe || blockedMe;
    const ku=localStorage.getItem('syrix-language')==='ku';
    const blockBtn=$('blockContactButton'), unblockBtn=$('unblockContactButton');
    if(blockBtn){blockBtn.style.display=blocked?'none':'block';blockBtn.textContent=ku?'Bikarhêner asteng bike':'حظر المستخدم';}
    if(unblockBtn){unblockBtn.style.display=blockedByMe?'block':'none';unblockBtn.textContent=ku?'Astengiyê rake':'إلغاء حظر المستخدم';}
    const notice=$('blockedChatNotice'), composer=document.querySelector('#screen-chat .composer');
    if(notice){notice.classList.toggle('show',blocked);notice.textContent=blockedMe&&!blockedByMe?'هذا المستخدم حظرك. لا يمكنك إرسال الرسائل إليه.':(ku?'Peyam nayên şandin dema astengkirin çalak e.':'لا يمكنكما تبادل الرسائل أثناء الحظر.');}
    if(composer)composer.style.display=blocked?'none':'flex';
  };

  window.saveMessageEdit = async function () {
    const value=$('messageEditInput').value.trim();
    if(!value || !messageEditTargetId) return toast('تعذر تحديد الرسالة أو أن النص فارغ.');
    try { await api.updateMessage(user.uid,activeChatId,messageEditTargetId,value); closeMessageEdit(); toast('تم حفظ تعديل الرسالة.'); }
    catch(e){err(e);}
  };
  window.toggleMessagePin = async function () {
    const row=selectedMessageRow; if(!row) return;
    const msg=currentMessages.get(row.dataset.messageId); if(!msg) return;
    try {
      const pinned=await api.getPinnedMessage(user.uid,activeChatId);
      if(pinned?.messageId===msg.id) { await api.unpinMessage(user.uid,activeChatId); row.classList.remove('pinned'); toast('تم إلغاء تثبيت الرسالة.'); }
      else { await api.pinMessage(user.uid,activeChatId,{id:msg.id,text:msg.text}); row.classList.add('pinned'); toast('تم تثبيت الرسالة لديك.'); }
      closeMessageOptions(); updatePinnedBar();
      const pin=await api.getPinnedMessage(user.uid,activeChatId);
      if(pin){$('pinnedBar').classList.add('show');$('pinnedBarText').textContent='📌 '+pin.text;}
      else $('pinnedBar').classList.remove('show');
    } catch(e){err(e);}
  };
  window.confirmMessageDelete = async function () {
    if(!pendingMessageDelete) return;
    const id=pendingMessageDelete.dataset.messageId;
    try { await api.hideMessage(user.uid,activeChatId,id); pendingMessageDelete.remove(); currentMessages.delete(id); closeMessageConfirm(); toast('تم إخفاء الرسالة من محادثتك.'); }
    catch(e){err(e);}
  };
  window.requestMessageDelete = function(kind) {
    const row=selectedMessageRow; if(!row) return;
    if(kind==='everyone') {
      if(!row.classList.contains('mine')) return;
      closeMessageOptions();
      if(!confirm('حذف هذه الرسالة لدى الجميع؟ لا يمكن التراجع عن ذلك.')) return;
      api.deleteMessage(activeChatId,row.dataset.messageId).then(()=>toast('تم حذف الرسالة لدى الجميع.')).catch(err);
      return;
    }
    closeMessageOptions(); pendingMessageDelete=row;
    $('messageConfirmTitle').textContent=v34Text('تأكيد الحذف','Jêbirinê piştrast bike');
    $('messageConfirmCopy').textContent=v34Text('هل تريد إخفاء هذه الرسالة من محادثتك فقط؟','Tu dixwazî vê peyamê tenê ji sohbetê xwe veşêrî?');
    $('messageConfirmOverlay').classList.add('open');
  };

  function removeChatRowForCurrentUser(chatId, contact) {
    hiddenChats.add(chatId);
    const row=[...document.querySelectorAll('#chatList .chat-item')].find(x=>x.dataset.chatId===chatId || (!chatId && x.dataset.uid===contact?.uid));
    row?.remove();
    updateChatCount(); updateUnreadNavBadge();
  }
  // "Delete conversation" clears the existing message history for this account only.
  // The other participant's messages remain untouched; the chat can be started again later.
  window.deleteConversationForContact = async function(contact) {
    const row=[...document.querySelectorAll('#chatList .chat-item')].find(x=>x.dataset.uid===contact?.uid || x.dataset.chatId===contact?.chatId || x.querySelector('.chat-name')?.textContent===contact?.name);
    const chatId=contact?.chatId || row?.dataset.chatId;
    if(!user || !chatId) throw new Error('تعذر تحديد المحادثة.');
    await api.clearConversationForMe(user.uid,chatId);
    removeChatRowForCurrentUser(chatId,contact);
  };
  // "Remove from chats" only hides the conversation from this account's list.
  // Its message history is preserved and becomes visible again when the chat is reopened.
  window.removeContactFromChats = async function(contact) {
    const row=[...document.querySelectorAll('#chatList .chat-item')].find(x=>x.dataset.uid===contact?.uid || x.dataset.chatId===contact?.chatId || x.querySelector('.chat-name')?.textContent===contact?.name);
    const chatId=contact?.chatId || row?.dataset.chatId;
    if(!user || !chatId) throw new Error('تعذر تحديد المحادثة.');
    await api.hideChat(user.uid,chatId);
    removeChatRowForCurrentUser(chatId,contact);
    toast(v34Text('تمت إزالة المستخدم من قسم الدردشات.','Bikarhêner ji beşa sohbetan hate rakirin.'));
  };
  window.getChatItemContact = function(item){ const c=contactFromChatItem(item); return {...c,uid:item?.dataset?.uid||'',chatId:item?.dataset?.chatId||''}; };
  window.addPersonAndOpenChat = async function(name,letter,handle,button) {
    const row=[...document.querySelectorAll('#screen-friends .person-row')].find(x=>x.querySelector('.person-name')?.textContent===name);
    const uid=row?.dataset.uid; if(!uid) return;
    try { const p=await api.getUser(uid); const id=await api.ensureChat(user.uid,profile,uid,p); await api.unhideChat(user.uid,id); hiddenChats.delete(id); await subscribeChats(); await openFirebaseChat({chatId:id,uid,name,alias:p.alias}); }
    catch(e){err(e);}
  };

  window.openContactProfile = function () {
    if(!activeContact) return;
    $('contactProfileAvatar').textContent=activeContact.letter;
    $('contactProfileName').textContent=activeContact.name;
    $('contactProfileNameDetail').textContent=activeContact.name;
    $('contactProfileHandle').textContent=activeContact.handle;
    $('contactProfileHandleDetail').textContent=activeContact.handle;
    $('contactProfileEmail').textContent='غير متاح للعرض';
    $('contactProfileStatus').textContent='غير متصل';
    updateContactSafetyUI(); showScreen('contact-profile');
  };

  document.addEventListener('click', event => {
    const choice=event.target.closest('.message-reaction-picker button[data-reaction]');
    if(!choice || !user || !activeChatId) return;
    const row=choice.closest('.message-row'); if(!row) return;
    const emoji=row.dataset.reaction || '';
    api.setReaction(user.uid,activeChatId,row.dataset.messageId,emoji).catch(err);
  });

  // Keep the visual chat list's legacy gesture/menu behavior, but never restore its demo HTML.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  updateAuthNote();
  showAuth();
})();
