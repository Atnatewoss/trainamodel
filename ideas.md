# ideas

## train a model (tam)

a tool that lets anyone provide a dataset, train a model, and get a client to use it.

### the flow

1. **load dataset** - user provides data (any format, any source)
2. **detect task type** - tam figures out what kind of model to train
3. **train model** - tam handles training via a pytorch wrapper
4. **get client** - tam generates a client library (python + typescript) that wraps the trained model so devs can use it in their projects
5. **studio** - a next.js dashboard where you can view training, interact with the model, upload new data, etc.

### the three pieces

#### 0. dataset loading (the input layer)
the user should not have to think about how to get their data in. tam accepts anything:

- **files**: csv, json, jsonl, parquet, xlsx, tsv, txt
- **archives**: zip, tar.gz — tam unpacks and inspects what's inside
- **images**: folders of images (png, jpg, webp, etc.)
- **audio**: wav, mp3, flac, ogg
- **urls/links**: download from a public URL, google drive, huggingface datasets, kaggle
- **APIs**: s3 bucket, GCS, notion export, airtable export

the loading pipeline:
1. detect the source type (file? url? archive? folder?)
2. if archive, unpack to a temp directory
3. detect the content type (tabular? images? audio? text?)
4. validate the dataset (are labels consistent? are there enough samples? missing data?)
5. convert to a internal standard format for training

for images/audio: tam expects a directory structure or a manifest file (csv/json) mapping files to labels. tam will validate the structure and give helpful errors ("expected folder structure: class_name/image.png")

for tabular: auto-detect columns, types, target column (if not specified, ask the user or try to infer from the column names / data distribution)

#### 1. core (training engine)
- python package that wraps pytorch
- takes a dataset + config, trains a model, saves it
- handles the messy parts (data preprocessing, train/test split, hyperparameters, etc.)
- exposes a simple API: `tam.train(dataset, config)` -> trained model
- could also support uploading the trained model somewhere (s3, huggingface, etc.)

**gpu / compute handling:**
- default: train on whatever is available locally (cpu, mps, cuda)
- auto-detect: check for cuda -> mps -> fallback to cpu
- user can override: `tam train --device cuda`, `tam train --device cpu`, `tam train --device mps`
- remote gpu support: allow pointing to a remote machine (SSH) or a cloud GPU (runpod, lambdalabs, etc.)
  - `tam train --remote ssh://user@host` — trains on a remote machine over SSH
  - `tam train --remote runpod://endpoint-id` — trains on a cloud GPU
  - tam handles: syncing data to remote, running training, pulling the model back
- if no GPU is found locally, tam can warn and suggest: "no GPU detected. train locally on CPU, or connect a remote GPU with --remote?"
- training config includes: device, batch size (auto-scaled based on available VRAM), number of workers

#### 1.5. task detection (what are we even training?)
before training, tam needs to figure out what kind of model this is. auto-detection based on the data:

**tabular data** (csv, json, parquet):
- classification (discrete labels) — e.g. spam/not spam, category prediction
- regression (continuous values) — e.g. price prediction, temperature forecasting
- tam looks at: column types, cardinality of target, number of unique values vs total rows

**image data** (folders of images, or manifest + files):
- image classification — e.g. cat vs dog, object recognition
- object detection — e.g. bounding boxes in images (needs bounding box annotations in the data)
- tam looks at: file extensions, directory structure (classes as folders = classification)

**audio data** (wav, mp3, etc.):
- audio classification — e.g. genre, speaker identification
- speech-to-text (needs transcriptions in the data)
- tam looks at: audio files + associated labels/transcripts

**text data** (txt, csv with text columns):
- text classification — e.g. sentiment, topic
- text generation — e.g. fine-tuning a small LM (needs enough data)
- tam looks at: text content, label columns

if tam can't auto-detect, it asks:
```
What kind of model do you want to train?
  1. Classification (categories)
  2. Regression (numbers)
  3. Image Classification
  4. Object Detection
  5. Audio Classification
  6. Text Classification
  7. Text Generation
```

the user can also always override: `tam train --task classification --data ./my_data`

#### 2. client libraries
- generated from the trained model's schema/weights
- **python client**: `pip install tam-client` — load model, run inference
- **typescript client**: `npm install tam-client` — same thing but for js/ts projects
- these are thin wrappers around the model, not full pytorch dependencies
- think of it like: the model is the API, the client is how you call it
- jinja templates for code generation — define the model interface once, generate clients for any language

#### 3. studio
- next.js app, local or hosted
- dashboard for viewing training runs, metrics, loss curves
- upload/manage datasets
- test inference interactively (type input, see output)
- compare models, version them
- could be a CLI command: `tam studio` -> opens the app locally
- eventually could be a hosted platform too

### product vision

**for developers**: you have data, you want a model. tam makes it dead simple.
- upload data -> train -> get a client -> use it in your app
- no ML expertise needed
- no worrying about pytorch, tensorflow, etc.

**for teams**: tam studio becomes your ML dashboard. version models, A/B test, monitor.

### potential features
- dataset validation and auto-cleaning
- automatic model selection (classification vs regression etc.)
- model versioning
- one-click deploy (api endpoint?)
- support for custom architectures
- plugin system for different frameworks (start with pytorch, add tensorflow later?)
- webhooks / callbacks on training completion
- multi-language client generation (python, typescript, go, rust?)
- dataset previews in studio (show sample rows, class distributions, image grids)
- data augmentation options for images/audio
- transfer learning / fine-tuning pretrained models (e.g. resnet for images, whisper for audio)
- export to ONNX for cross-framework compatibility

### naming
- **tam** = train a model
- `tam train` - train a model
- `tam client` - generate a client
- `tam studio` - launch the dashboard

### project structure

```
trainamodel/
├── src/
│   ├── dataset/          # step 0: loading + validation
│   │   ├── loaders/      # format-specific loaders (csv, json, images, audio, etc.)
│   │   ├── validators/   # dataset validation, type detection
│   │   ├── transforms/   # preprocessing, normalization, augmentation
│   │   └── dataset.py    # main Dataset class, entry point
│   │
│   ├── trainer/          # step 1: training engine
│   │   ├── models/       # model architectures (classifier, regressor, image, audio, etc.)
│   │   ├── optimizers/   # optimizer configs
│   │   ├── device.py     # GPU/CPU detection, remote GPU handling
│   │   └── trainer.py    # main Trainer class, training loop
│   │
│   ├── client/           # step 2: client generation
│   │   ├── templates/    # jinja templates for python, typescript, etc.
│   │   └── generator.py  # code generation from model schema
│   │
│   ├── common/           # shared across all steps
│   │   ├── config.py     # config loading, validation
│   │   ├── logging.py    # logging setup
│   │   ├── storage.py    # save/load models, datasets
│   │   └── types.py      # shared type definitions, enums
│   │
│   └── utils/            # general utilities
│       ├── io.py         # file I/O, download helpers
│       ├── math.py       # math helpers
│       ├── crypto.py     # hashing, checksums
│       └── misc.py       # everything else
│
├── studio/               # step 3: next.js dashboard
│   ├── src/
│   │   ├── app/          # next.js app router
│   │   ├── components/   # UI components
│   │   ├── lib/          # api client, helpers
│   │   └── styles/       # tailwind, etc.
│   ├── public/
│   └── package.json
│
├── tests/
│   ├── dataset/
│   ├── trainer/
│   ├── client/
│   └── integration/
│
├── cli/                  # CLI entry point
│   └── main.py           # tam CLI (train, client, studio commands)
│
├── pyproject.toml        # python package config
├── README.md
└── ideas.md              # you are here
```

**why this structure:**
- `src/dataset/`, `src/trainer/`, `src/client/` — each step of the pipeline is isolated and testable on its own
- `src/common/` — shared stuff (config, types, storage) that multiple steps need. no circular deps.
- `src/utils/` — pure utility functions, no business logic, no side effects
- `studio/` — completely separate (it's a next.js app), but lives in the same repo
- `cli/` — thin entry point that wires the src modules together into CLI commands
- `tests/` — mirrors the src structure
