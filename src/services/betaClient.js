// Vite replaces the entire production client in beta builds.
import { betaProfiles } from '../utils/betaRestore';
const id = betaProfiles()[0];
const key = 'solo-beta:profile:' + id;
const user = { id, user_metadata: JSON.parse(localStorage.getItem(key) || '{"username":"Atleta"}') };
export const supabaseConfigurationError = null;
export const supabase = {
  auth: {
    onAuthStateChange: () => ({ data: {} }),
    getSession: async () => ({ data: { session: { user } } }),
    updateUser: async ({ data }) => {
      localStorage.setItem(key, JSON.stringify({ ...user.user_metadata, ...data }));
      return { error: null };
    },
  },
  functions: { invoke: async () => ({ error: new Error('A importação por IA está desativada no Beta.') }) },
};
