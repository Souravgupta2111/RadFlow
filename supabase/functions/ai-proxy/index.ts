import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const requestData = await req.json()
    
    // Retrieve the OpenRouter API key from Supabase Secrets
    // Set this using: supabase secrets set OPENROUTER_API_KEY=<your-openrouter-api-key>
    const apiKey = Deno.env.get('OPENROUTER_API_KEY')?.trim()
    
    if (!apiKey) {
      throw new Error("Missing OPENROUTER_API_KEY secret")
    }
    
    // Route requests to OpenRouter's Gemini 2.5 Flash model
    requestData.model = "google/gemini-2.5-flash"

    // Forward the request to OpenRouter
    const openRouterResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://radflow.app', // OpenRouter requires Referer
        'X-Title': 'Radflow', // OpenRouter title
      },
      body: JSON.stringify(requestData)
    })

    // If streaming and upstream succeeded, return the readable stream directly
    if (requestData.stream && openRouterResponse.ok) {
      return new Response(openRouterResponse.body, {
        status: openRouterResponse.status,
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/event-stream',
        },
      })
    }

    // Otherwise, parse and return the JSON while preserving OpenRouter status
    const rawBody = await openRouterResponse.text()
    let data: unknown
    try {
      data = JSON.parse(rawBody)
    } catch {
      data = { error: { message: rawBody || `OpenRouter error (${openRouterResponse.status})` } }
    }
    
    return new Response(JSON.stringify(data), {
      status: openRouterResponse.status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
