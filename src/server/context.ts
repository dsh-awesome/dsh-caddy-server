import type { MultiServer } from './transport';

export interface Execution {
  name: string;
  arguments: unknown;
  signal: AbortSignal;
  agent?: { id: string };
}

type Decision = {
  kind: 'allow' | 'deny' | 'ask' | 'cancel';
  reason?: string;
  displayReason?: { en: string; zh: string };
};

export interface Context {
  tools: { register(tool: object): () => void };
  on(
    event: 'tools/pre-execute',
    listener: (exec: Execution, next: () => Promise<Decision>) => Promise<Decision>,
    options: { prepend: boolean },
  ): void;
  inject(
    keys: string[],
    register: (scope: { dshMultiServer: MultiServer; effect(fn: () => () => void): void }) => void,
  ): void;
  connection: {
    fetch: {
      register(route: {
        path: string;
        methods: string[];
        requestBody: 'buffered';
        fetch(request: Request): Promise<Response>;
      }): void;
    };
  };
}
