import { AppError, assert } from '../security';

export interface ClaudeConfig {
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
}

export type ToolUse = {
  type: 'tool_use';
  id: string;
  name: string;
  input: unknown;
};

export type ClaudeBlock =
  | { type: 'text'; text: string }
  | ToolUse
  | { type: string; [key: string]: unknown };

export type ClaudeMessage = {
  role: 'user' | 'assistant';
  content: string | ClaudeBlock[];
};

export type ClaudeTool = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
};

export interface ClaudeResponse {
  content: ClaudeBlock[];
  stop_reason: string | null;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

export function claudeText(response: ClaudeResponse): string {
  return response.content
    .filter(
      (block): block is { type: 'text'; text: string } =>
        block.type === 'text' &&
        typeof block.text === 'string'
    )
    .map(block => block.text)
    .join('\n')
    .trim();
}

export class ClaudeClient {
  constructor(
    private config: ClaudeConfig,
    private send: typeof fetch = fetch.bind(globalThis),
  ) {}

  get configured() {
    return Boolean(
      this.config.ANTHROPIC_API_KEY &&
      this.config.ANTHROPIC_MODEL
    );
  }

  get model() {
    return this.config.ANTHROPIC_MODEL || '';
  }

  async message(
    system: string,
    messages: ClaudeMessage[],
    tools: ClaudeTool[] = []
  ): Promise<ClaudeResponse> {
    assert(this.configured, 'Claude API не настроен', 503);

    let response: Response;

    try {
      response = await this.send(
        'https://api.anthropic.com/v1/messages',
        {
          method: 'POST',
          signal: AbortSignal.timeout(30000),
          headers: {
            Authorization: 'Bearer ' + this.config.ANTHROPIC_API_KEY,
            'anthropic-version': '2026-10-21',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: this.model,
            system,
            messages,
            max_tokens: 1600,
            output_config: { effort: 'low' },
            ...(tools.length ? { tools } : {}),
          }),
        }
      );
   } catch (error) {
  const message = error instanceof Error
    ? error.message
    : 'Unknown error';

  const key = this.config.ANTHROPIC_API_KEY;

  console.error(
    'claude.request.failed',
    key ? message.replaceAll(key, '[hidden]') : message
  );

  throw new AppError(
    'Claude временно недоступен. Попробуй позже.',
    502
  );
}

    if (response.status === 429) {
      throw new AppError(
        'Лимит Claude API исчерпан. Попробуй позже.',
        503
      );
    }

    assert(
      response.ok,
      'Claude временно недоступен. Проверь настройку API.',
      502
    );

    const data = await response.json()
      .catch(() => null) as ClaudeResponse | null;

    assert(
      data && Array.isArray(data.content),
      'Некорректный ответ Claude',
      502
    );

    return data;
  }
}