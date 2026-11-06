"""TypeScript HTTP client template for a tam model."""

TYPESCRIPT_TEMPLATE = '''/** Auto-generated tam HTTP client for {{ model_name }}. */

export type Prediction = {
  prediction: string | number;
  confidence?: number;
};

export class TamModelClient {
  constructor(
    private readonly modelId = "{{ model_id }}",
    private readonly baseUrl = "{{ base_url }}",
  ) {}

  async predict(input: Record<string, unknown>): Promise<Prediction> {
    const response = await fetch(`${this.baseUrl}/models/${this.modelId}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      throw new Error(`tam inference failed: ${response.status} ${await response.text()}`);
    }
    return response.json() as Promise<Prediction>;
  }

  async predictBatch(inputs: Record<string, unknown>[]): Promise<Prediction[]> {
    const response = await fetch(`${this.baseUrl}/models/${this.modelId}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inputs),
    });
    if (!response.ok) {
      throw new Error(`tam inference failed: ${response.status} ${await response.text()}`);
    }
    return response.json() as Promise<Prediction[]>;
  }
}

// Local default:
export const {{ client_name }} = new TamModelClient();

// Remote deployment example:
// const remoteModel = new TamModelClient("{{ model_id }}", "https://your-tam-api.example.com");
'''
