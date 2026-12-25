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
        // Decode only after Supabase has authenticated this exact token.
        const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
        if (!Number.isSafeInteger(exp) || exp * 1000 <= Date.now()) return next(new Error('Unauthorized'));
        socket.data.expiresAt = exp * 1000;
        socket.data.userId = data.user.id;
    } catch {
        return next(new Error('Unauthorized'));
    }
    next();
}
