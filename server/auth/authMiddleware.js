import { supabase } from '../supabaseAdmin.ts';

export async function authMiddleware(req, res, next) {
    try {
        const header = req.headers.authorization;
        if (!header) {
            return res.status(401).json({ error: "Unauthorized: No authorization header provided" });
        }

        const token = /^Bearer ([^\s]+)$/i.exec(header)?.[1];
        if (!token) {
            return res.status(401).json({ error: "Unauthorized: Invalid token" });
        }

        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (error || !user) {
            return res.status(401).json({ error: "Unauthorized: User not found" });
        }
        req.user = user;
        next();
    } catch {
        res.status(500).json({ error: "An unexpected error occurred" });
    }
}
