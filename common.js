import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider, signInWithRedirect, linkWithRedirect, getRedirectResult, signOut, EmailAuthProvider } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, updateDoc, increment, deleteDoc, addDoc, collection, getDocs, serverTimestamp, query, where, orderBy, limit } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const firebaseConfig = {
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

// ---- optional Google sign-in (redirect based, works where popups are blocked) ----
export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithRedirect(auth, provider);
}
// Link Google to the anonymous device account so the uid (and every paste) survives.
// Falls back to a plain sign-in when that Google account is already linked somewhere else.
export async function linkGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const u = await new Promise(res => { const un = onAuthStateChanged(auth, x => { un(); res(x); }); });
  if (u && u.isAnonymous) {
    try { await linkWithRedirect(u, provider); return; }
    catch (e) { console.error('link failed, signing in instead', e); }
  }
  await signInWithRedirect(auth, provider);
}

export async function finishGoogleSignIn() {
  try { const r = await getRedirectResult(auth); return r && r.user || null; } catch (e) { console.error('sign-in redirect', e); return null; }
}
export async function signOutNow() { try { await signOut(auth); } catch (e) {} }
export function isGoogleUser(u) { return !!(u && u.providerData && u.providerData.some(p => p.providerId === 'google.com')); }

export function whenAuth() {
  return new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, u => { if (u) { unsub(); resolve(u); } }, reject);
    signInAnonymously(auth).catch(reject);
  });
}

export function currentUser() {
  return new Promise(res => { const un = onAuthStateChanged(auth, u => { un(); res(u); }); });
}

export { doc, getDoc, setDoc, updateDoc, increment, deleteDoc, addDoc, collection, getDocs, serverTimestamp, query, where, orderBy, limit };

// ---- expiry ----
export const EXPIRY = { '1h': 3600e3, '1d': 86400e3, '1w': 604800e3, 'never': 0 };
export function fmtLeft(expires, now = Date.now()) {
  if (!expires) return 'never expires';
  const ms = expires - now;
  if (ms <= 0) return 'expired';
  const m = Math.round(ms / 60000);
  if (m < 60) return 'expires in ' + Math.max(m, 1) + ' min';
  const h = Math.round(ms / 3600000);
  if (h < 48) return 'expires in ' + h + ' h';
  return 'expires in ' + Math.round(ms / 86400000) + ' days';
}

// ---- optional password (AES-GCM, key from PBKDF2). The server only ever sees ciphertext. ----
const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pw, salt) {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptText(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pw, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  return { content: b64e(ct), crypt: 'v1.' + b64e(salt) + '.' + b64e(iv) };
}
export async function decryptText(content, crypt, pw) {
  const [v, s, i] = String(crypt).split('.');
  if (v !== 'v1') throw new Error('unsupported');
  const key = await deriveKey(pw, b64d(s));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(i) }, key, b64d(content));
  return new TextDecoder().decode(pt);
}

// ---- compression (gzip via CompressionStream, base64). comp:'gz' marks a compressed paste; old pastes have no comp. ----
async function pipeBytes(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
export async function packText(text) {
  if (typeof CompressionStream === 'undefined') return { content: text, comp: 'none' };
  try {
    const z = b64e(await pipeBytes(new TextEncoder().encode(text), new CompressionStream('gzip')));
    if (z.length < text.length) return { content: z, comp: 'gz' };
  } catch (e) { console.error(e); }
  return { content: text, comp: 'none' };
}
export async function unpackText(content, comp) {
  if (comp !== 'gz') return content;
  return new TextDecoder().decode(await pipeBytes(b64d(content), new DecompressionStream('gzip')));
}

const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newId(len = 8) {
  const r = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(r, b => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

export const SITE_ORIGIN = location.origin;
export const BASE = location.pathname.startsWith('/kode') ? '/kode' : '';
export const viewUrl = id => `${location.origin}${BASE}/?s=${id}`;   // real file path, so Pages answers 200 and link previews work
export const legacyViewUrl = id => `${location.origin}${BASE}/s/${id}`;
// Raw links must use the text/plain endpoint, never an HTML Pages fallback.
// Read-only plain-text endpoint (Cloudflare Worker, no redirect). Fails closed for private, encrypted, expired and missing pastes.
export const RAW_READ = "https://kode-raw.karimhassan-books.workers.dev";
export const rawUrl = id => `${RAW_READ}/${encodeURIComponent(id)}`;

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

// ---- Ads: one switch. Placeholders only, no third-party script. ----
export const ADS_ENABLED = false;
export function initAds() {
  if (!ADS_ENABLED) return;
  document.querySelectorAll('[data-ad-slot]').forEach(el => {
    el.innerHTML = '<div class="ad-slot"><span>Advertisement</span><div>Ad placeholder · ' + (el.dataset.adSlot === 'home' ? '728x90' : '300x250') + '</div></div>';
  });
}

// ---- PWA: register the app-shell service worker ----
if ('serviceWorker' in navigator) {
  // register right away: waiting for 'load' is unreliable because the Firebase imports can finish after it
  navigator.serviceWorker.register(BASE + '/sw.js', { scope: BASE + '/' }).catch(() => {});
}
