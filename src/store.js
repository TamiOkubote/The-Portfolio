import { createClient } from '@supabase/supabase-js';
import { KEY, OWNER, URL as SUPABASE_URL } from './config.js';
import { getStrip, removeStripLocal as removeStripData } from './planner.js';

const client = createClient(SUPABASE_URL, KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
});
const urls = new Map();
let ownerSignedIn = false;

if (import.meta.env.DEV && typeof window !== 'undefined') window.__calendarSupabase = client;

export async function fetchState() {
  try {
    const { data, error } = await client.from('calendar_state').select('key,value,updated_at').in('key', ['calendar', 'goals']);
    if (error || !data) return null;
    const state = { calendar: undefined, goals: undefined, updatedAt: { calendar: null, goals: null } };
    data.forEach(({ key, value, updated_at }) => { state[key] = value; state.updatedAt[key] = updated_at; });
    return state;
  } catch {
    return null;
  }
}

export async function pushState(key, value, updatedAt = new Date().toISOString()) {
  try {
    const { error } = await client.from('calendar_state').upsert({
      key, value, updated_at: updatedAt,
    }, { onConflict: 'key' });
    return !error;
  } catch {
    return false;
  }
}

export async function sendLink(email) {
  try {
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}${location.pathname}?owner=1` },
    });
    return !error;
  } catch {
    return false;
  }
}

export function onOwner(cb) {
  const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
        ownerSignedIn = session?.user?.email === OWNER;
    if (ownerSignedIn) {
      const params = new URLSearchParams(location.search);
      if (params.has('code') || params.has('owner')) {
        history.replaceState(history.state, '', location.pathname);
        location.hash = 'calendar';
      }
    }
    cb(ownerSignedIn);
  });
  return () => subscription.unsubscribe();
}

export async function signOut() {
  try {
    const { error } = await client.auth.signOut();
    return !error;
  } catch {
    return false;
  }
}

export const isOwner = () => ownerSignedIn;

export async function uploadStrip(id) {
  if (!ownerSignedIn) return null;
  try {
    const blob = await getStrip(id);
    if (!blob) return null;
    const { error } = await client.storage.from('strips').upload(`${id}.jpg`, blob, {
      contentType: 'image/jpeg', upsert: true,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function stripUrl(id) {
  try {
    const blob = await getStrip(id);
    if (blob) {
      if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob));
      return urls.get(id);
    }
  } catch {}
  return client.storage.from('strips').getPublicUrl(`${id}.jpg`).data.publicUrl;
}

export async function removeStripLocal(id) {
  const url = urls.get(id);
  if (url) URL.revokeObjectURL(url);
  urls.delete(id);
  await removeStripData(id);
}

export async function removeStripRemote(id) {
  if (!ownerSignedIn) return true;
  try {
    const { error } = await client.storage.from('strips').remove([`${id}.jpg`]);
    return !error;
  } catch {
    return false;
  }
}

export async function dropStrip(id) {
  await removeStripLocal(id);
  return removeStripRemote(id);
}
