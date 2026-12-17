export interface MdebertaPrediction {
  label:
    | 'SAFE'
    | 'PROFANITY'
    | 'TARGETED_ABUSE'
    | 'HARASSMENT'
    | 'VIOLENT_THREAT'
    | 'EDUCATIONAL_OR_REPORTING_CONTEXT'
    | 'UNCERTAIN';
  raw_predicted_label: string;
  confidence: number;
  second_label: string;
  second_confidence: number;
  uncertain: boolean;
  scores: Record<string, number>;
  model_id: string;
  latency_ms: number;
}

export type MdebertaClassifyResult =
  | { available: true; prediction: MdebertaPrediction }
  | { available: false; error: string };

export function getModerationServiceBaseUrl(): string {
  return (process.env.MODERATION_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/+$/, '');
}

export async function classifyTextWithMdeberta(
  text: string,
  contextMessages?: string[]
): Promise<MdebertaClassifyResult> {
  const baseUrl = getModerationServiceBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 2500),
        ...(contextMessages && contextMessages.length > 0
          ? { context_messages: contextMessages.slice(-5) }
          : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return {
        available: false,
        error: `Moderation inference returned HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ''}`,
      };
    }

    const data = (await res.json()) as MdebertaPrediction;
    if (!data || typeof data.label !== 'string' || typeof data.confidence !== 'number') {
      return {
        available: false,
        error: 'Moderation inference returned malformed prediction payload',
      };
    }

    return { available: true, prediction: data };
  } catch (err) {
    return {
      available: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach SafeConnect AI moderation service',
    };
  }
}

export async function checkMdebertaServiceHealth(): Promise<{
  available: boolean;
  modelLoaded: boolean;
  modelId: string;
  error: string | null;
}> {
  const baseUrl = getModerationServiceBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/health`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return {
        available: false,
        modelLoaded: false,
        modelId: 'microsoft/mdeberta-v3-base',
        error: `HTTP ${res.status}`,
      };
    }
    const body = (await res.json()) as {
      modelLoaded?: boolean;
      modelId?: string;
      error?: string | null;
    };
    return {
      available: Boolean(body.modelLoaded),
      modelLoaded: Boolean(body.modelLoaded),
      modelId: body.modelId || 'microsoft/mdeberta-v3-base',
      error: body.error ?? null,
    };
  } catch (err) {
    return {
      available: false,
      modelLoaded: false,
      modelId: 'microsoft/mdeberta-v3-base',
      error: err instanceof Error ? err.message : 'Service unreachable',
    };
  }
}
