/** Ask a model on Cloudflare Workers AI for JSON that matches `schema`. Text only. */
export async function generateWithWorkersAI({ ai, model, prompt, schema, maxOutputTokens = 4096, timeoutMs = 45_000 }) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Workers AI did not answer in time')), timeoutMs);
  });
  const request = ai.run(model, {
    messages: [{ role: 'user', content: prompt }],
    max_tokens: maxOutputTokens,
    response_format: { type: 'json_schema', json_schema: { name: 'result', schema, strict: true } },
    chat_template_kwargs: { enable_thinking: false },
  });

  let data;
  try {
    data = await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }

  const output = data?.response ?? data?.choices?.[0]?.message?.content;
  if (!output) throw new Error('Workers AI returned an empty response');
  let result = output;
  if (typeof output === 'string') {
    try {
      result = JSON.parse(output);
    } catch {
      throw new Error('Workers AI returned JSON that could not be parsed');
    }
  }
  // The schema is not guaranteed, and the page relies on these fields.
  const missing = (schema.required || []).filter((key) => !(key in result));
  if (missing.length) throw new Error(`Workers AI left out: ${missing.join(', ')}`);
  return result;
}
