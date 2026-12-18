import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getGeminiApiKeys } from "../_shared/gemini-pipeline.ts";
import { rateLimit, tooManyRequests } from "../_shared/auth.ts";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

let proxyRr = 0;

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const authHeader = req.headers.get("Authorization");
        if (!authHeader) {
            return new Response(JSON.stringify({ error: "Missing authorization header" }), {
                status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
        }

        const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
        const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

        const supabaseAuthClient = createClientCheck(supabaseUrl, supabaseAnonKey, authHeader);
        const { data: { user }, error: authError } = await supabaseAuthClient.auth.getUser();

        if (authError || !user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
        }

        // The browser now routes all direct AI calls through here, so cap usage per user.
        if (!(await rateLimit(`groq-proxy:${user.id}`, 40, 60))) return tooManyRequests(corsHeaders);

        const keys = getGeminiApiKeys();
        if (keys.length === 0) throw new Error("No Gemini API keys configured on server");

        const contentType = req.headers.get("content-type") || "";
        if (contentType.includes("multipart/form-data")) {
            throw new Error("Audio transcription not supported on this endpoint anymore.");
        }

        const body = await req.json();
        const startOffset = proxyRr++ % keys.length;
        let lastResponse: Response | null = null;

        for (let attempt = 0; attempt < keys.length; attempt++) {
            const apiKey = keys[(startOffset + attempt) % keys.length];
            const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${apiKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(body)
            });
            lastResponse = res;
            if (res.ok || (res.status !== 429 && res.status !== 401 && res.status !== 403 && res.status < 500)) {
                break;
            }
        }

        const data = lastResponse ? await lastResponse.text() : JSON.stringify({ error: "Upstream unavailable" });
        return new Response(data, {
            status: lastResponse ? lastResponse.status : 503,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
        });

    } catch (error: any) {
        console.error("AI Proxy Error:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
    }
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
function createClientCheck(url: string, anon: string, authHeader: string) {
    return createClient(url, anon, {
        global: { headers: { Authorization: authHeader } }
    });
}
