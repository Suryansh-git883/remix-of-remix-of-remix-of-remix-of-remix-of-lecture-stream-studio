// Browser Firebase app (public web config). Only Firebase Auth is used in the browser;
// all database reads/writes go through server functions with the service account.
import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

export const firebaseConfig = {
  apiKey: "AIzaSyDoXkK4o1dOb5lUy0IxQUpT9XNkO-QbYaE",
  authDomain: "eduspark-book.firebaseapp.com",
  projectId: "eduspark-book",
  storageBucket: "eduspark-book.firebasestorage.app",
  messagingSenderId: "48745796688",
  appId: "1:48745796688:web:7189f964c5ec9edcbced55",
};

export function firebaseApp() {
  return getApps()[0] ?? initializeApp(firebaseConfig);
}

export function firebaseAuth() {
  return getAuth(firebaseApp());
}
