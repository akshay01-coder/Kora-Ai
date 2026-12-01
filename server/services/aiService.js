import crypto from 'crypto';

const GEMINI_MODELS = [
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];
const GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile'];

function extractJSON(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty AI response');
  }
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const objStart = cleaned.indexOf('{');
    const arrStart = cleaned.indexOf('[');
    let start = -1;
    let end = -1;

    if (arrStart !== -1 && (objStart === -1 || arrStart < objStart)) {
      start = arrStart;
      end = cleaned.lastIndexOf(']');
    } else if (objStart !== -1) {
      start = objStart;
      end = cleaned.lastIndexOf('}');
    }

    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Failed to parse valid JSON from AI response');
  }
}

async function callGemini(model, prompt, { systemPrompt = '', jsonMode = false, temperature = 0.8, timeoutMs = 25000 }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: 8192,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (systemPrompt) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!text) throw new Error(`Gemini ${model} returned empty text`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function callGroq(model, prompt, { systemPrompt = '', jsonMode = false, temperature = 0.8, timeoutMs = 25000 }) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: prompt });

    const body = {
      model,
      messages,
      temperature,
      max_tokens: 8000,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    };

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    if (!text) throw new Error('Groq returned empty text');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateAIResponse(prompt, options = {}) {
  const errors = [];

  for (const model of GEMINI_MODELS) {
    try {
      const text = await callGemini(model, prompt, options);
      return { text, provider: model };
    } catch (err) {
      errors.push(`${model}: ${err.message}`);
    }
  }

  for (const model of GROQ_MODELS) {
    try {
      const text = await callGroq(model, prompt, options);
      return { text, provider: model };
    } catch (err) {
      errors.push(`${model}: ${err.message}`);
    }
  }

  throw new Error(`All AI providers failed -> ${errors.join(' | ')}`);
}

export async function generateAIJSON(prompt, options = {}) {
  const { text, provider } = await generateAIResponse(prompt, { ...options, jsonMode: true });
  return { data: extractJSON(text), provider };
}

export function hashQuestion(str) {
  return crypto.createHash('sha256').update(String(str).trim().toLowerCase()).digest('hex').slice(0, 16);
}
