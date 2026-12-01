import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const OPENROUTER_MODELS = [
  "~deepseek/deepseek-flash-latest",
  "deepseek/deepseek-v4.1-flash",
  "~google/gemini-flash-latest",
]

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

    let openRouterResponse: Response | null = null
    let lastRawBody = ""

    // Route through ~deepseek/deepseek-flash-latest with automatic 404 model failover
    for (let i = 0; i < OPENROUTER_MODELS.length; i++) {
      const candidateModel = OPENROUTER_MODELS[i]
      const payload = { ...requestData, model: candidateModel }

      const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://radflow.app', // OpenRouter requires Referer
          'X-Title': 'Radflow', // OpenRouter title
        },
        body: JSON.stringify(payload)
      })

      if (resp.status === 404 && i < OPENROUTER_MODELS.length - 1) {
        await resp.body?.cancel()
        continue
      }

      openRouterResponse = resp
      break
    }

    if (!openRouterResponse) {
      throw new Error("No OpenRouter models succeeded")
    }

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
    lastRawBody = await openRouterResponse.text()
    let data: unknown
    try {
      data = JSON.parse(lastRawBody)
    } catch {
      data = { error: { message: lastRawBody || `OpenRouter error (${openRouterResponse.status})` } }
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
