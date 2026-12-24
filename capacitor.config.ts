// Capacitor configuration for building real Android (.apk/.aab) and iOS (.ipa) binaries
// from this Vite production build (dist/).
//
// Build steps on your computer (with Node.js & Android Studio / Xcode):
//   1. npm run build
//   2. npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
//   3. npx cap add android   (or: npx cap add ios)
//   4. npx cap sync
//   5. npx cap open android  (then Build > Build Bundle(s) / APK(s) > Build APK(s))

const config = {
  appId: 'com.karachisafe.app',
  appName: 'Karachi SAFE',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  android: {
    backgroundColor: '#ECEEEF',
    allowMixedContent: false,
  },
  ios: {
    backgroundColor: '#ECEEEF',
    contentInset: 'automatic',
  },
};

export default config;
