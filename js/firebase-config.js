// Firebase Configuration
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";
import { getMessaging, isSupported } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging.js";

const firebaseConfig = {
  apiKey: "AIzaSyBvex0k5egFs21pUXi5Qxb02Twm-Cipc4k",
  authDomain: "reptra-flow.firebaseapp.com",
  projectId: "reptra-flow",
  storageBucket: "reptra-flow.firebasestorage.app",
  messagingSenderId: "1093610783137",
  appId: "1:1093610783137:web:09e1d58bc10740f3ee4be0",
  measurementId: "G-902JNVFV8D"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Messaging only if supported (requires HTTPS + service worker)
export let messaging = null;
isSupported().then(supported => {
  if (supported) {
    messaging = getMessaging(app);
  }
}).catch(() => {});

export default app;
