/**
 * API Service for Biztechnosys AI Support Bot
 * Handles both standard and streaming chat endpoints
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/**
 * Standard (non-streaming) chat request
 * POST /api/chat
 */
export async function sendChatMessage({ message, sessionId, userId }) {
  const response = await fetch(`${API_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      session_id: sessionId || null,
      user_id: userId || null,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Server responded with ${response.status}`);
  }

  return response.json();
}

/**
 * Streaming chat request using Server-Sent Events
 * POST /api/chat/stream
 *
 * @param {Object} params
 * @param {string} params.message
 * @param {string} params.sessionId
 * @param {string} params.userId
 * @param {function} params.onContent - called with each text chunk
 * @param {function} params.onMetadata - called with final metadata object
 * @param {function} params.onError - called on error
 * @param {AbortSignal} params.signal - abort signal for cancellation
 */
export async function streamChatMessage({ message, sessionId, userId, onContent, onMetadata, onError, signal }) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        session_id: sessionId || null,
        user_id: userId || null,
      }),
      signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Server responded with ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const dataStr = line.slice(6).trim();
          if (dataStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.type === 'content' && parsed.content) {
              onContent(parsed.content);
            } else if (parsed.type === 'metadata') {
              onMetadata(parsed);
            } else if (parsed.type === 'error') {
              onError(new Error(parsed.detail || 'Stream error'));
            }
          } catch {
            // Skip malformed JSON chunks
          }
        }
      }
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      onError(err);
    }
  }
}

/**
 * Get session details
 * GET /api/sessions/:sessionId
 */
export async function getSession(sessionId) {
  const response = await fetch(`${API_BASE_URL}/api/sessions/${sessionId}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch session: ${response.status}`);
  }
  return response.json();
}

/**
 * Health check
 * GET /api/health
 */
export async function healthCheck() {
  const response = await fetch(`${API_BASE_URL}/api/health`);
  if (!response.ok) {
    throw new Error('Backend health check failed');
  }
  return response.json();
}
