// Reads a wine label photo with Claude and returns the details it can see.
// Called by the app with the person's sign-in (only family members get an
// answer). The Anthropic key is the Supabase secret ANTHROPIC_API_KEY, never
// in the app or the repository. Deployed with verify_jwt on.
//
// Request:  POST { image: "<base64 JPEG>", back?: "<base64 JPEG>" }
// Response: { fields: { kind, producer, name, vintage, variety, region,
//             country, size_ml, drink_from, drink_to }, model }
//           Fields Claude can't read are null.

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const nullable = (type: string) => ({ type: [type, "null"] });

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "producer", "name", "vintage", "variety", "region", "country", "size_ml", "drink_from", "drink_to"],
  properties: {
    kind: { type: ["string", "null"], enum: ["red", "white", "rose", "sparkling", "fortified", "dessert", "other", null] },
    producer: nullable("string"),
    name: nullable("string"),
    vintage: nullable("integer"),
    variety: nullable("string"),
    region: nullable("string"),
    country: nullable("string"),
    size_ml: nullable("integer"),
    drink_from: nullable("integer"),
    drink_to: nullable("integer"),
  },
};

const PROMPT = `These are photos of a wine bottle's label (the first is the front; a second, if present, is the back).
Read what the label says and fill in each field. Use null for anything the label doesn't show; don't guess a vintage or a drinking window that isn't printed.
- producer: the winery or maker, as printed (e.g. "Penfolds").
- name: the wine's own name or range, without the producer or vintage (e.g. "Bin 389"). If it has no separate name, use the variety.
- vintage: the year, as a number. Non-vintage: null.
- variety: the grape or blend as printed (e.g. "Cabernet Shiraz").
- region: the region as printed (e.g. "Barossa Valley"). country: in English (e.g. "Australia").
- kind: red, white, rose, sparkling, fortified (port, sherry, apera, muscat, tawny), dessert (botrytis, late harvest) or other.
- size_ml: from the printed volume (750 mL is 750, 1.5 L is 1500).`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  // Only people who have joined the family.
  const auth = req.headers.get("Authorization") ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY") ?? req.headers.get("apikey") ?? "", {
    global: { headers: { Authorization: auth } },
  });
  const { data: member, error: memberError } = await db.rpc("is_member");
  if (memberError || member !== true) return json({ error: "Not in the family" }, 403);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "Label reading is not set up (no ANTHROPIC_API_KEY)" }, 503);

  let body: { image?: string; back?: string };
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  if (!body.image || body.image.length > 4_000_000) return json({ error: "No photo, or too big" }, 400);

  const images: Anthropic.Beta.BetaContentBlockParam[] = [body.image, body.back]
    .filter((b): b is string => !!b)
    .map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } }));

  const client = new Anthropic({ apiKey });
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: [...images, { type: "text", text: PROMPT }] }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);

    if (response.stop_reason === "refusal") return json({ error: "Claude couldn't read this label" }, 422);
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return json({ error: "No answer" }, 502);
    const fields = JSON.parse(text.text);
    return json({ fields, model: response.model });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "Busy, try again shortly" }, 429);
    if (error instanceof Anthropic.AuthenticationError) return json({ error: "The Anthropic key is wrong" }, 503);
    if (error instanceof Anthropic.APIError) return json({ error: `Claude error ${error.status}` }, 502);
    return json({ error: "Couldn't read the label" }, 500);
  }
});
