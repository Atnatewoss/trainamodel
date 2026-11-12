export interface DatasetColumn {
  name: string;
  dtype?: string;
  nullable?: boolean;
  unique_count?: number;
}

export interface DatasetInfo {
  id: string;
  name: string;
  filename: string;
  rows: number | null;
  task: string | null;
  size: string;
  sizeBytes: number;
  columns: string[];
  columnDetails: DatasetColumn[];
  createdAt: string;
  sourcePath: string;
  /** Temporary aliases for pages that migrate in the Studio page PRs. */
  files: string[];
  path: string;
  num_rows: number | null;
  size_bytes?: number;
}

export interface ModelSplit {
  total?: number;
  train?: number;
  val?: number;
  test?: number;
  val_fraction?: number;
  test_fraction?: number;
}

export interface ModelSummary {
  id: string;
  name: string;
  task: string;
  modelClass: string;
  optimizer: string;
  epochs: number;
  createdAt: string;
  targetColumn: string;
  test: Record<string, number | null>;
  split: ModelSplit;
  numFeatures: number;
  numClasses: number;
  sizeMb: number | null;
  numParams?: number | null;
  hasPlot: boolean;
  hasModel?: boolean;
  datasetId?: string;
  hfModelId?: string | null;
  tamCompatible?: boolean;
  initMode?: "scratch" | "finetune";
  baseModelId?: string | null;
}

export interface ModelDetail extends ModelSummary {
  datasetName: string;
  datasetId: string;
  device: string;
  batchSize: number;
  lr: number;
  optimizerKwargs: Record<string, unknown>;
  labelMap: Record<string, number> | null;
  history: Record<string, Array<number | null>>;
  modelPath: string;
}

export interface RunResult {
  status?: string;
  summary?: {
    history?: Record<string, Array<number | null>>;
    split?: ModelSplit;
    optimizer?: string;
    test?: Record<string, number | null>;
    model_path?: string;
    plot_path?: string;
    init_mode?: "scratch" | "finetune";
    base_model_id?: string | null;
  };
  model_dir?: string;
}

export interface RemoteCredential {
  label: string;
  configured: boolean;
  source: string | null;
  hint?: string;
}

export interface RemoteProvider {
  name: string;
  capabilities: string[];
  credential: RemoteCredential | null;
}

export interface RemoteLimits {
  max_timeout_seconds: number;
  max_concurrent_jobs: number;
  max_submissions_per_hour: number;
  max_submissions_per_day: number;
}

export interface RemoteHardware {
  name: string;
  pretty_name?: string;
  cpu?: string;
  ram?: string;
  accelerator?: string | null;
  unit_cost_usd?: number;
  unit_label?: string;
}

export type RemoteJobStatus =
  | "queued"
  | "preparing"
  | "submitted"
  | "running"
  | "finalizing"
  | "completed"
  | "failed"
  | "cancelled"
  | "timed_out";

export interface RemoteJob {
  id: string;
  provider: string;
  external_id: string | null;
  status: RemoteJobStatus;
  model_id: string | null;
  config: Record<string, unknown>;
  result: { model_id?: string; model_dir?: string } | null;
  error: string | null;
  created_at: string | null;
  updated_at: string | null;
}
