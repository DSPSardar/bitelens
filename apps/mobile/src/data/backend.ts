import { localBackend } from './local';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Supabase when configured; otherwise the on-device demo mode. */
export const backend: Backend = url && anonKey ? createSupabaseBackend(url, anonKey) : localBackend;
