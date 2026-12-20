// Shared Firebase Admin init for Vercel functions.
// Env: FIREBASE_SERVICE_ACCOUNT = the full JSON of a service-account key (Firebase Console → Project settings → Service accounts → Generate new private key)
import { initializeApp, cert, getApps, getApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import crypto from 'node:crypto';

export function admin() {
    if (!getApps().length) {
        const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
        if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT env var is not set');
        initializeApp({ credential: cert(JSON.parse(raw)) });
    }
    return { db: getFirestore(), messaging: getMessaging() };
}

// Signed links let the service worker snooze a reminder without opening the app.
export function signAction(uid, taskId, exp) {
    const secret = process.env.REMINDER_SECRET || process.env.CRON_SECRET || '';
    return crypto.createHmac('sha256', secret).update(`${uid}|${taskId}|${exp}`).digest('hex').slice(0, 32);
}
export function verifyAction(uid, taskId, exp, sig) {
    if (!sig || !exp || Date.now() > Number(exp)) return false;
    const good = signAction(uid, taskId, exp);
    return good.length === String(sig).length && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(String(sig)));
}

// When Firestore answers NOT_FOUND, say which project and database the server used, and ask the
// REST API for Google's full explanation (the gRPC error has none). No secrets are returned.
export async function firestoreDiag(db) {
    const out = { projectId: null, databaseId: null, rest: null };
    try {
        const app = getApp();
        let raw = {}; try { raw = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}'); } catch { }
        out.projectId = app.options.projectId || raw.project_id || process.env.GOOGLE_CLOUD_PROJECT || null;
        out.keyProject = raw.project_id || null;
        out.serviceAccountProject = String(raw.client_email || '').split('@')[1] || null;
        out.databaseId = (db && db.databaseId) || '(default)';
        out.envOverrides = ['GOOGLE_CLOUD_PROJECT', 'GCLOUD_PROJECT', 'FIRESTORE_EMULATOR_HOST', 'GOOGLE_APPLICATION_CREDENTIALS'].filter(k => process.env[k]);
        const tok = await app.options.credential.getAccessToken();
        const r = await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(out.projectId)}/databases/${encodeURIComponent(out.databaseId)}/documents/editorialsMeta/status`,
            { headers: { Authorization: 'Bearer ' + tok.access_token }, signal: AbortSignal.timeout(8000) });
        const j = await r.json().catch(() => ({}));
        out.rest = { status: r.status, message: (j.error && j.error.message) || (r.ok ? 'read OK' : '') };
    } catch (e) { out.rest = { status: 0, message: String(e.message || e).slice(0, 300) }; }
    return out;
}
