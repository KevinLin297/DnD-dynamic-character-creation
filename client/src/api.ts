import axios from 'axios';
import { signOutAndClearDrafts, supabase } from './supabaseClient';


const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

const owners = new WeakMap<object, string | undefined>();

api.interceptors.request.use(async (config) => {
    const {
        data: { session },
    } = await supabase.auth.getSession();
    owners.set(config, session?.user?.id);
    if (session) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    return config;
});

api.interceptors.response.use(
    async response => {
        const owner = owners.get(response.config);
        if (owner) {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user?.id !== owner) throw new axios.CanceledError('Account changed');
        }
        return response;
    },
    async (error) => {
        if (error.response?.status === 401) {
            const authorization = error.config?.headers?.Authorization;
            if (typeof authorization === 'string' && authorization.startsWith('Bearer ')
                && await signOutAndClearDrafts(authorization.slice(7))) {
                window.dispatchEvent(new Event('auth-expired'));
            }
        }

        return Promise.reject(error);
    },
);

export default api;
