import axios from 'axios';
import { signOutAndClearDrafts, supabase } from './supabaseClient';


const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

api.interceptors.request.use(async (config) => {
    const {
        data: { session },
    } = await supabase.auth.getSession();
    if (session) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        if (error.response?.status === 401) {
            await signOutAndClearDrafts();
            window.dispatchEvent(new Event('auth-expired'));
        }

        return Promise.reject(error);
    },
);

export default api;
