import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyBVqLK-zM4jpqgUsYUULTXmJswevtRbZZE",
  authDomain: "linkbox-1f3f1.firebaseapp.com",
  projectId: "linkbox-1f3f1",
  storageBucket: "linkbox-1f3f1.firebasestorage.app",
  messagingSenderId: "270043434972",
  appId: "1:270043434972:web:2c15f53eab44d8fa8ec919"
};

// True raw endpoint (Apps Script web app returning text/plain). Set after deploy.
export const RAW_API = "https://script.google.com/macros/s/AKfycbwpnvJgX49hiF4bC7aLW0Z0aEbxhr7pFAvyMfiO0TsLmXuA3xPGyD-VOyj75TBhN7yp/exec";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export function whenAuth() {
  return new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, u => { if (u) { unsub(); resolve(u); } }, reject);
    signInAnonymously(auth).catch(reject);
  });
}

export { doc, getDoc, setDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp };

const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newId(len = 8) {
  const r = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(r, b => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

export const BASE = location.pathname.startsWith('/linkbox') ? '/linkbox' : '';
export const viewUrl = id => `${location.origin}${BASE}/s/${id}`;
export const rawUrl = id => RAW_API ? `${RAW_API}?id=${id}` : `${location.origin}${BASE}/s/${id}/raw`;

export function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function fmtDate(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' +
         d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function fmtSize(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

export const LANGS = ['auto','plaintext','javascript','typescript','python','lua','html','css','json','bash','c','cpp','csharp','java','go','rust','php','ruby','sql','yaml','markdown','xml','kotlin','swift','dart','ini','diff'];

const EXT_MAP = { js:'javascript', mjs:'javascript', ts:'typescript', py:'python', lua:'lua', html:'html', htm:'html', css:'css', json:'json', sh:'bash', bash:'bash', c:'c', h:'c', cpp:'cpp', cc:'cpp', hpp:'cpp', cs:'csharp', java:'java', go:'go', rs:'rust', php:'php', rb:'ruby', sql:'sql', yml:'yaml', yaml:'yaml', md:'markdown', xml:'xml', kt:'kotlin', swift:'swift', dart:'dart', ini:'ini', txt:'plaintext', diff:'diff' };
export function langFromName(name) {
  const m = (name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m && EXT_MAP[m[1]] || 'plaintext';
}

export async function copyText(t, btn, label) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = t; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  if (btn) { const old = btn.innerHTML; btn.innerHTML = label || 'Copied'; setTimeout(() => btn.innerHTML = old, 1400); }
}
