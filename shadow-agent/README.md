# العميل الظل: بناء APK

## الطريقة 1: أمر واحد (تحتاج Node 18+ و JDK 17 و Android SDK)
    ./build.sh
الملف الناتج: android/app/build/outputs/apk/debug/app-debug.apk
انقله للموبايل وثبّته (فعّل "التثبيت من مصادر غير معروفة").

## الطريقة 2: Android Studio
    npm install
    npx cap add android
    npx cap sync android
    npx cap open android
ثم Build > Build APK(s).

## تعديل اللعبة
عدّل www/index.html ثم شغّل: npx cap sync android

## للنشر على Google Play
Build > Generate Signed Bundle (AAB)، واحتفظ بملف المفتاح (keystore) في مكان آمن.
