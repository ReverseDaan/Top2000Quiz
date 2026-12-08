// Inloggen (Google) + voortgang opslaan in Firestore. Wordt alleen geladen als firebase-config.js is ingevuld.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut as fbSignOut }
  from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, getDocs, writeBatch, query, limit, getCountFromServer, onSnapshot }
  from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore accepteert geen undefined

export async function init(cfg, hooks) {
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' }); // altijd het accountkeuzescherm tonen
  let user = null;

  getRedirectResult(auth).catch((e) => { if (hooks.onError) hooks.onError(e); });
  onAuthStateChanged(auth, (u) => { user = u; hooks.onUser(u); });

  const uid = () => { if (!user) throw new Error('niet ingelogd'); return user.uid; };

  return {
    async signIn() {
      try { await signInWithPopup(auth, provider); }
      catch (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await signInWithRedirect(auth, provider);
        else throw e;
      }
    },
    signOut() { return fbSignOut(auth); },

    pushAnswer(a) { return setDoc(doc(db, 'users', uid(), 'answers', a.id), clean(a)); },
    pushState(s) { return setDoc(doc(db, 'users', uid()), clean(s)); },
    // Compacte kennis-samenvatting (1 teken per nummer) zodat Team niet alle antwoorden hoeft te lezen.
    // Wie is er bezig met welke lijst (genre/decennium)? Voor iedereen leesbaar, schrijven alleen onder je eigen uid.
    async listClaims() { const snap = await getDocs(collection(db, 'claims')); const out = []; snap.forEach((d) => out.push(d.data())); return out; },
    setClaim(c) { return setDoc(doc(db, 'claims', c.id), { kind: c.kind, key: c.key, name: c.name, uid: uid(), ts: Date.now() }); },
    clearClaim(id) { return deleteDoc(doc(db, 'claims', id)); },
    // Live meekijken naar de samenvattingen van alle spelers (voor lijsten die het team samen leegmaakt)
    watchUsers(cb) { return onSnapshot(collection(db, 'users'), (snap) => { const rows = []; snap.forEach((d) => { const v = d.data() || {}; rows.push({ uid: d.id, known: typeof v.known === 'string' ? v.known : '' }); }); cb(rows); }, () => {}); },
    pushKnown(k) { return setDoc(doc(db, 'users', uid()), { known: k }, { merge: true }); },

    // Beheerder = mag de hele users-collectie lezen (bepaald door de Firestore-regels, niet door de app).
    async isAdmin() {
      try { await getDocs(query(collection(db, 'users'), limit(1))); return true; }
      catch (e) { return false; }
    },
    async listUsers(opts) {
      const withCount = !opts || opts.count !== false;
      const snap = await getDocs(collection(db, 'users'));
      const rows = [];
      snap.forEach((d) => { const v = d.data() || {}; const pf = v.profile || {}; rows.push({ uid: d.id, name: pf.name || '', first: pf.first || '', email: pf.email || '', updated: v.stateUpdated || 0, known: typeof v.known === 'string' ? v.known : '' }); });
      if (withCount) await Promise.all(rows.map(async (r) => {
        try { r.count = (await getCountFromServer(collection(db, 'users', r.uid, 'answers'))).data().count; } catch (e) { r.count = null; }
      }));
      return rows.sort((a, b) => b.updated - a.updated);
    },
    async loadUser(id) {
      const snap = await getDocs(collection(db, 'users', id, 'answers'));
      const answers = []; snap.forEach((d) => answers.push(d.data()));
      answers.sort((a, b) => a.ts - b.ts);
      const st = await getDoc(doc(db, 'users', id));
      return { answers: answers, state: st.exists() ? st.data() : {} };
    },

    // Nieuw account = online nog geen antwoorden en geen opgeslagen toestand.
    async isNewAccount() {
      const id = uid();
      const snap = await getDocs(collection(db, 'users', id, 'answers'));
      if (snap.size > 0) return false;
      const st = await getDoc(doc(db, 'users', id));
      return !st.exists();
    },

    // Stuurt lokale antwoorden die nog niet online staan omhoog; geeft online-only antwoorden + toestand terug.
    async reconcile(localAnswers) {
      const id = uid();
      const snap = await getDocs(collection(db, 'users', id, 'answers'));
      const remote = new Map();
      snap.forEach((d) => remote.set(d.id, d.data()));
      const localIds = new Set(localAnswers.map((a) => a.id));
      const missing = localAnswers.filter((a) => !remote.has(a.id));
      for (let i = 0; i < missing.length; i += 400) {
        const batch = writeBatch(db);
        missing.slice(i, i + 400).forEach((a) => batch.set(doc(db, 'users', id, 'answers', a.id), clean(a)));
        await batch.commit();
      }
      const st = await getDoc(doc(db, 'users', id));
      return { answers: Array.from(remote.values()).filter((a) => !localIds.has(a.id)), state: st.exists() ? st.data() : null };
    }
  };
}
