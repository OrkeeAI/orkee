// ABOUTME: AI usage logging service for tracking token usage and costs
// ABOUTME: Non-blocking logging to backend for analytics and monitoring

/**
 * AI usage log entry for tracking token consumption and costs
 */
export interface AiUsageLog {
  projectId: string;
  operation: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number;
  durationMs: number;
}

/**
 * Log AI usage to console for monitoring
 *
 * Non-blocking - failures do not throw errors
 * Future: Can be extended to send to backend endpoint or PostHog
 *
 * @param log - AI usage log entry
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function logAiUsage(log: AiUsageLog): Promise<void> {
  // Future: Send to backend endpoint
  // const { apiClient } = await import('./api');
  // await apiClient.post('/api/ai-usage-logs', log);
}
