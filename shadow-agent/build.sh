#!/usr/bin/env bash
# يبني APK للتجربة (debug). يتطلب: Node 18+، JDK 17، Android SDK (أو Android Studio).
set -e
npm install
[ -d android ] || npx cap add android
# تثبيت الاتجاه عمودي + ملء الشاشة
MANIFEST=android/app/src/main/AndroidManifest.xml
grep -q screenOrientation "$MANIFEST" || sed -i 's/<activity /<activity android:screenOrientation="portrait" /' "$MANIFEST"
npx cap sync android
cd android && ./gradlew assembleDebug
echo
echo "تم! الملف هنا: android/app/build/outputs/apk/debug/app-debug.apk"
