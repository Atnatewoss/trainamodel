"""TypeScript client template for TAM models."""

TYPESCRIPT_TEMPLATE = '''// Auto-generated TAM client for {{ model_name }}

import * as fs from "fs";
import * as path from "path";

interface Metadata {
  task_type: string;
  num_features: number;
  num_classes?: number;
  target_column: string;
  label_map: Record<string, Record<string, number>>;
  [key: string]: any;
}

interface PredictionResult {
  prediction: string | number;
  confidence?: number;
}

export class TAMModel {
  private modelDir: string;
  private metadata: Metadata | null = null;

  private constructor(modelDir: string) {
    this.modelDir = modelDir;
  }

  static load(modelDir: string): TAMModel {
    const instance = new TAMModel(modelDir);
    instance.loadMetadata();
    return instance;
  }

  private loadMetadata(): void {
    const metaPath = path.join(this.modelDir, "metadata.json");
    if (!fs.existsSync(metaPath)) {
      throw new Error(`Metadata not found: ${metaPath}`);
    }
    this.metadata = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
  }

  info(): Metadata {
    if (!this.metadata) {
      throw new Error("Model not loaded");
    }
    return { ...this.metadata };
  }

  predict(inputs: Record<string, any> | Record<string, any>[]): PredictionResult | PredictionResult[] {
    const single = !Array.isArray(inputs);
    const inputArray = single ? [inputs] : inputs;

    const results = inputArray.map((inp) => this.predictSingle(inp));
    return single ? results[0] : results;
  }

  private predictSingle(inputs: Record<string, any>): PredictionResult {
    const tensor = this.prepareInputTensor(inputs);
    // Note: For actual inference, you would call the model here
    // This is a placeholder that returns the raw output
    return { prediction: 0 };
  }

  private prepareInputTensor(inputs: Record<string, any>): number[] {
    const labelMap = this.metadata?.label_map || {};
    const targetCol = this.metadata?.target_column;

    const features: number[] = [];
    for (const [col, val] of Object.entries(inputs)) {
      if (col === targetCol) continue;
      if (labelMap[col] && typeof val === "string") {
        features.push(labelMap[col][val] || 0);
      } else {
        features.push(Number(val));
      }
    }

    return features;
  }
}

// Example usage:
// const model = TAMModel.load("./my-model");
// console.log(model.info());
// console.log(model.predict({ feature_1: 1.0, feature_2: "cat" }));
'''
