SYRIX V79 — حزمة المصدر والتسليم إلى Claude
==========================================

ما هذه الحزمة؟
---------------
هذه ملفات مشروع SYRIX V79 الحالية، مجهزة ليقوم Claude بتغليف واجهة الويب الحالية كتطبيق Android APK. لا تبدأ مشروعاً جديداً ولا تعِد تصميم الواجهة.

المكونات
--------
- index.html: واجهة SYRIX.
- syrix-firebase.js: Firebase Authentication وCloud Firestore.
- syrix-firebase-bridge.js: ربط الواجهة بالخدمات.
- firestore.rules: قواعد Firestore.
- firebase.json و.firebaserc: إعدادات Firebase، والمشروع الافتراضي syrix-506.
- manifest.webmanifest وsw.js وأيقونات PWA.
- syrix-dark-neon.png وsyrix-light-silver-cyan.png: أصول الهوية البصرية.
- tests/: ملفات اختبارات قواعد Firestore. لم تُشغّل حالياً بناءً على طلب صاحب المشروع.
- HANDOFF-TO-CLAUDE-AR.txt: تعليمات Claude لبناء APK.
- AUDIT-STATUS-AR.txt: الحالة الفعلية وحدود التحقق.

المطلوب من Claude
-----------------
اقرأ HANDOFF-TO-CLAUDE-AR.txt أولاً. المطلوب بناء مشروع Android قابل لإعادة البناء وAPK قابل للتثبيت إن نجح البناء، مع المحافظة على وظائف الويب وFirebase كما هي.

Firebase
--------
Project ID: syrix-506
لا تنشر قواعد Firestore أو Hosting، ولا تغيّر إعدادات Firebase Console، ولا تنشئ مشروعاً أو قاعدة بيانات جديدة. لا تضع مفاتيح Admin أو service-account داخل التطبيق.

قرار الاختبارات
---------------
صاحب المشروع طلب عدم تشغيل الاختبارات حالياً. لا تشغّل اختبارات آلية أو Firebase Emulator، ولا تتصل بـ Firebase الحي. يجب أن يظهر ذلك بوضوح في أي تقرير تسليم.

الحالة
------
لم يتم نشر الموقع أو القواعد، ولم يتم اختبار حسابات حقيقية، ولم يتم بناء APK بعد. إعدادات Firebase الموجودة في الملفات لا تثبت أن الخدمات مفعّلة في Firebase Console. راجع AUDIT-STATUS-AR.txt للتفاصيل.
