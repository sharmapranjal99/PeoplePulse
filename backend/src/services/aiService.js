// Groq AI integration (server-side only; the API key never leaves the backend).
// Uses Groq's OpenAI-compatible REST API through Node's built-in fetch.
import { HttpError } from '../utils/httpError.js';

const GROQ_BASE = 'https://api.groq.com/openai/v1';
const REQUEST_TIMEOUT_MS = 25000;
const STATUS_CACHE_MS = 10 * 60 * 1000;

export const AI_ADVISORY_NOTICE =
  'AI-generated suggestions are advisory only. They must be reviewed by HR and must not be used on their own to decide promotion, termination, compensation or any other employment outcome.';

const SYSTEM_PROMPT = [
  'You are an HR performance-development assistant.',
  'You receive an ANONYMIZED employee performance profile as JSON.',
  'Write constructive, specific, professional development feedback based ONLY on the provided data.',
  'Do not invent facts, names, projects or numbers that are not in the data.',
  'Do not recommend or decide promotion, termination, compensation, discipline or any employment outcome.',
  'Respond with ONLY a JSON object with exactly these keys:',
  '"summary" (string, 2-4 sentences),',
  '"strengths" (array of 1-4 short strings),',
  '"improvementAreas" (array of 1-4 short strings),',
  '"trainingRecommendations" (array of 1-4 short strings: concrete training or development activities).',
].join(' ');

const unavailable = (message) => new HttpError(503, message, { code: 'AI_UNAVAILABLE' });

// ---------- output validation: never pass unvalidated model output to the UI ----------
const cleanText = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
function cleanList(v, maxItems, maxLen) {
  if (!Array.isArray(v)) return null;
  const items = v.map((x) => cleanText(x, maxLen)).filter(Boolean).slice(0, maxItems);
  return items.length ? items : null;
}

export function validateFeedback(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const summary = cleanText(data.summary, 800);
  const strengths = cleanList(data.strengths, 4, 200);
  const improvementAreas = cleanList(data.improvementAreas, 4, 200);
  const trainingRecommendations = cleanList(data.trainingRecommendations, 4, 200);
  if (summary.length < 20 || !strengths || !improvementAreas || !trainingRecommendations) return null;
  return { summary, strengths, improvementAreas, trainingRecommendations };
}

export function createAiService(groqConfig, { fetchImpl = globalThis.fetch } = {}) {
  let statusCache = null;

  async function groqFetch(path, init = {}) {
    if (!groqConfig.enabled) throw unavailable('Live AI generation is unavailable: no Groq API key is configured on the server.');
    let response;
    try {
      response = await fetchImpl(`${GROQ_BASE}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${groqConfig.apiKey}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw new HttpError(504, 'The AI service did not respond in time. Please try again.', { code: 'AI_TIMEOUT' });
      throw unavailable('The AI service could not be reached. Please try again later.');
    }
    if (response.status === 401 || response.status === 403) throw unavailable('Live AI generation is unavailable: the Groq API key was rejected.');
    if (response.status === 429) throw new HttpError(429, 'The AI provider rate limit was reached. Please wait and try again.', { code: 'AI_RATE_LIMITED' });
    if (!response.ok) throw unavailable(`The AI service returned an error (HTTP ${response.status}). Please try again later.`);
    return response.json();
  }

  return {
    // Cached availability check (verifies the key and that the model is offered)
    async status() {
      if (!groqConfig.enabled) return { configured: false, available: false, model: null, message: 'Live AI generation is unavailable: no Groq API key is configured.' };
      if (statusCache && Date.now() - statusCache.at < STATUS_CACHE_MS) return statusCache.value;
      let value;
      try {
        const models = await groqFetch('/models');
        const ids = (models?.data || []).map((m) => m.id);
        const available = ids.includes(groqConfig.model);
        value = { configured: true, available, model: groqConfig.model, message: available ? 'Groq AI is connected.' : `The configured model "${groqConfig.model}" is not available for this Groq account.` };
      } catch (err) {
        value = { configured: true, available: false, model: groqConfig.model, message: err.message };
      }
      statusCache = { at: Date.now(), value };
      return value;
    },

    // Generates advisory feedback from an anonymized profile; output is validated
    async generateFeedback(anonymizedProfile) {
      const body = {
        model: groqConfig.model,
        temperature: 0.3,
        max_tokens: 900,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(anonymizedProfile) },
        ],
      };
      // gpt-oss models reason before answering: keep it short and out of the reply
      if (groqConfig.model.startsWith('openai/gpt-oss')) {
        body.reasoning_effort = 'low';
        body.include_reasoning = false;
      }
      const data = await groqFetch('/chat/completions', { method: 'POST', body: JSON.stringify(body) });
      const feedback = validateFeedback(data?.choices?.[0]?.message?.content);
      if (!feedback) throw new HttpError(502, 'The AI service returned an invalid response. No feedback was generated - please try again.', { code: 'AI_INVALID_OUTPUT' });
      return { feedback, model: data.model || groqConfig.model };
    },
  };
}
