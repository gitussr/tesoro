/**
 * The single source of truth for phases and modules.
 * The sidebar, breadcrumbs, homepage and chapter ordering are all derived from it.
 * Slugs are part of public URLs: do not change one after its chapters are published.
 */
export interface Module {
  number: number;
  slug: string;
  title: string;
  topics: string;
}

export interface Phase {
  number: number;
  slug: string;
  title: string;
  /** What the learner can do afterwards, in one sentence. */
  summary: string;
  /** The skills of the world, each with an icon of AppIcon.astro. */
  objectives: [icon: string, skill: string][];
  prerequisites: string;
  technologies: string[];
  project: string;
  modules: Module[];
}

type ModuleEntry = [slug: string, title: string, topics: string];

const outline: (Omit<Phase, 'number' | 'slug' | 'modules'> & { modules: ModuleEntry[] })[] = [
  {
    title: 'Programming Foundations',
    summary: 'Write, organize and version your own Python programs.',
    objectives: [
      ['Braces', 'Write programs with functions, classes and modules'],
      ['Bug', 'Find and fix errors methodically'],
      ['GitBranch', 'Test your code and manage it with Git'],
    ],
    prerequisites: 'None',
    technologies: ['Python', 'VS Code', 'Git', 'pytest'],
    project: 'A command-line expense tracker with tests',
    modules: [
      ['introduction-to-programming', 'Introduction to Programming and Python', 'Programs · Setup · Variables · Control flow · Collections · Functions'],
      ['intermediate-python', 'Intermediate Python', 'Modules · Files · Errors · Classes'],
      ['advanced-python', 'Advanced Python for Engineering', 'Type hints · Iterators · Decorators · Async code'],
      ['developer-tools', 'Developer Tools and Software Engineering', 'Terminal · Git · Testing · Packaging'],
    ],
  },
  {
    title: 'Mathematics, Data Science and Machine Learning',
    summary: 'Understand the math behind learning algorithms, then train models on real data.',
    objectives: [
      ['Sigma', 'Read the notation used in machine learning'],
      ['ChartColumn', 'Clean, explore and plot a dataset'],
      ['Scale', 'Train a model and judge whether it is any good'],
    ],
    prerequisites: 'Phase 01',
    technologies: ['NumPy', 'pandas', 'Matplotlib', 'scikit-learn'],
    project: 'A house price predictor with an honest evaluation',
    modules: [
      ['mathematics-for-ai', 'Mathematics for AI Engineers', 'Vectors · Matrices · Derivatives · Probability'],
      ['data-science-with-python', 'Data Science with Python', 'NumPy · pandas · Cleaning · Visualization'],
      ['machine-learning-fundamentals', 'Machine Learning Fundamentals', 'Regression · Classification · Overfitting · Metrics'],
      ['machine-learning-engineering', 'Machine Learning Engineering', 'Features · Pipelines · Validation · Experiment tracking'],
    ],
  },
  {
    title: 'Deep Learning and Neural Networks',
    summary: 'Build a neural network by hand, then with PyTorch.',
    objectives: [
      ['Undo2', 'Explain backpropagation without hand-waving'],
      ['Stethoscope', 'Diagnose a model that will not train'],
      ['Repeat', 'Write a complete PyTorch training loop'],
    ],
    prerequisites: 'Phases 01 and 02',
    technologies: ['PyTorch', 'NumPy'],
    project: 'An image classifier built from scratch, then in PyTorch',
    modules: [
      ['neural-network-fundamentals', 'Neural Network Fundamentals', 'Neurons · Layers · Activations · Backpropagation'],
      ['training-neural-networks', 'Training Neural Networks', 'Loss · Optimizers · Regularization · Learning rate'],
      ['pytorch-engineering', 'PyTorch Engineering', 'Tensors · Autograd · Modules · Data loading'],
      ['deep-learning-applications', 'Deep Learning Applications', 'Vision · Sequences · Transfer learning'],
    ],
  },
  {
    title: 'LLM Fundamentals and Transformers',
    summary: 'Open up a language model and see how it turns text into predictions.',
    objectives: [
      ['Route', 'Trace a sentence through a Transformer'],
      ['Focus', 'Implement attention yourself'],
      ['GraduationCap', 'Explain how LLMs are trained and why they make things up'],
    ],
    prerequisites: 'Phase 03',
    technologies: ['PyTorch', 'Transformers', 'Tokenizers'],
    project: 'A small GPT-style model trained on text you choose',
    modules: [
      ['natural-language-processing', 'Natural Language Processing', 'Tokenization · Embeddings · Language models'],
      ['attention-mechanisms', 'Attention Mechanisms', 'Queries, keys and values · Self-attention · Masking'],
      ['transformer-architecture', 'Transformer Architecture', 'Multi-head attention · Positions · Encoder and decoder'],
      ['llm-training-and-inference', 'LLM Training and Inference', 'Pretraining · Alignment · Sampling · Context windows'],
    ],
  },
  {
    title: 'LLM Application Engineering',
    summary: 'Turn a model into a useful application that works with your own data.',
    objectives: [
      ['Cable', 'Call model APIs and control cost and failure'],
      ['ListChecks', 'Get reliable, structured output from a model'],
      ['SearchCheck', 'Build and measure a retrieval pipeline'],
    ],
    prerequisites: 'Phase 01. Phase 04 is recommended.',
    technologies: ['LLM APIs', 'Pydantic', 'Embeddings'],
    project: 'A question-answering tool that cites your documents',
    modules: [
      ['llm-apis', 'LLM APIs and Model Providers', 'Messages · Streaming · Retries · Cost'],
      ['prompt-engineering', 'Prompt Engineering and Structured Outputs', 'Instructions · Examples · Schemas · Validation'],
      ['retrieval-augmented-generation', 'Retrieval-Augmented Generation', 'RAG · Chunking · Embeddings · Search · Reranking · Citations'],
      ['multimodal-ai', 'Multimodal AI and Application Patterns', 'Images · Audio · Documents · Common app patterns'],
    ],
  },
  {
    title: 'AI Agents and Orchestration',
    summary: 'Give models tools, memory and limits.',
    objectives: [
      ['Infinity', 'Write an agent loop without a framework'],
      ['Signpost', 'Decide when an agent is the wrong choice'],
      ['Users', 'Coordinate several agents and recover from failures'],
    ],
    prerequisites: 'Phase 05',
    technologies: ['LangChain', 'LangGraph', 'MCP'],
    project: 'A research agent that asks before it acts',
    modules: [
      ['ai-agent-fundamentals', 'AI Agent Fundamentals', 'Agent loop · Tool calling · Memory · Stopping'],
      ['langchain', 'LangChain', 'Models · Tools · Chains · When to skip it'],
      ['langgraph', 'LangGraph and Stateful Agents', 'Graphs · State · Checkpoints · Human approval'],
      ['multi-agent-systems', 'Multi-Agent Systems and Protocols', 'Roles · Handoffs · MCP · Failure modes'],
    ],
  },
  {
    title: 'Backend, Databases and System Engineering',
    summary: 'Build the services and storage that AI applications depend on.',
    objectives: [
      ['ShieldCheck', 'Design and secure an API'],
      ['Database', 'Model data and write efficient queries'],
      ['DraftingCompass', 'Choose an architecture and defend the trade-offs'],
    ],
    prerequisites: 'Phases 01 and 05',
    technologies: ['FastAPI', 'PostgreSQL', 'pgvector', 'Redis'],
    project: 'A multi-user backend for your document assistant',
    modules: [
      ['backend-with-fastapi', 'Backend Engineering with FastAPI', 'Routes · Validation · Authentication · Background work'],
      ['database-engineering', 'Database Engineering', 'SQL · Schema design · Indexes · Transactions'],
      ['vector-databases', 'Vector Database Engineering', 'Similarity search · Index types · Filtering'],
      ['ai-system-architecture', 'AI System Architecture', 'Queues · Caching · Scaling · Failure isolation'],
    ],
  },
  {
    title: 'Evaluation, Security and Observability',
    summary: 'Find out whether your system works, and keep it safe when it does not.',
    objectives: [
      ['ClipboardCheck', 'Build an evaluation set that catches regressions'],
      ['Footprints', 'Trace a bad answer back to its cause'],
      ['ShieldAlert', 'Defend against prompt injection and data leaks'],
    ],
    prerequisites: 'Phases 05 and 06',
    technologies: ['pytest', 'OpenTelemetry'],
    project: 'An evaluation and red-team report for your own agent',
    modules: [
      ['llm-evaluation', 'LLM Evaluation and Testing', 'Test sets · Graders · Regression testing'],
      ['ai-observability', 'AI Observability', 'Traces · Metrics · Cost · Alerts'],
      ['ai-security', 'AI Security Engineering', 'Prompt injection · Permissions · Data leaks'],
      ['responsible-ai', 'Responsible AI and Privacy', 'Bias · Consent · Privacy · Documentation'],
    ],
  },
  {
    title: 'Optimization, Deployment and Production',
    summary: 'Make it faster and cheaper, then run it for real users.',
    objectives: [
      ['Split', 'Decide between prompting, retrieval and fine-tuning'],
      ['Gauge', 'Serve a model and measure its performance'],
      ['Rocket', 'Deploy, monitor and roll back safely'],
    ],
    prerequisites: 'Phases 05 to 08',
    technologies: ['LoRA', 'vLLM', 'Docker', 'GitHub Actions'],
    project: 'The capstone: a complete LLM product in production',
    modules: [
      ['fine-tuning', 'Fine-Tuning and Model Optimization', 'LoRA · Datasets · Quantization · Distillation'],
      ['llm-serving', 'LLM Inference and Serving', 'Batching · KV cache · Latency · Throughput'],
      ['deployment', 'Deployment and Cloud Infrastructure', 'Containers · CI/CD · Cloud services · Secrets'],
      ['production-engineering', 'Production Engineering and Capstone', 'Reliability · Incidents · Cost · Capstone'],
    ],
  },
];

let moduleNumber = 0;

export const phases: Phase[] = outline.map((phase, index) => ({
  ...phase,
  number: index + 1,
  slug: `phase-${pad(index + 1)}`,
  modules: phase.modules.map(([slug, title, topics]) => ({
    number: ++moduleNumber,
    slug,
    title,
    topics,
  })),
}));

/** 1 -> "01" */
export function pad(value: number): string {
  return String(value).padStart(2, '0');
}
