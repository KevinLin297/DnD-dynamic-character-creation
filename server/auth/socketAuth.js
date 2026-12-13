import { supabase } from '../supabaseAdmin.ts';

export async function authenticateSocket(socket, next) {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token.trim()) {
        return next(new Error('Unauthorized'));
    }

    try {
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data?.user?.id) {
            return next(new Error('Unauthorized'));
        }
        socket.data.userId = data.user.id;
    } catch {
        return next(new Error('Unauthorized'));
    }
    next();
}
