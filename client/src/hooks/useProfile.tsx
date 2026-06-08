import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

export default function useProfile() {
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setUsername(null);
        setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        console.log("Profile fetch error:", profileError);
        setUsername(null);
      } else {
        setUsername(profile?.username ?? "No Username Found");
      }

      setLoading(false);
    }

    loadProfile();
  }, []);

  return { username, loading };
}