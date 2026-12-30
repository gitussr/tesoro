/**
 * The external links on the /resources page, in the order in which they appear.
 * Open every link before adding it, and describe only what you saw there.
 * `phase` is the phase in which the resource becomes useful.
 */
export interface Resource {
  title: string;
  href: string;
  /** Who is behind it. */
  by: string;
  /** What it is good for, in one sentence. */
  note: string;
  phase: number;
}

export interface ResourceGroup {
  id: string;
  title: string;
  intro: string;
  items: Resource[];
}

export const resourceGroups: ResourceGroup[] = [
  {
    id: 'tools',
    title: 'Tools',
    intro: 'All of these are free to use. You need the first three for Phase 01.',
    items: [
      { title: 'Python', href: 'https://www.python.org/downloads/', by: 'python.org', note: 'The language itself. Chapter 1 walks through the installation.', phase: 1 },
      { title: 'Visual Studio Code', href: 'https://code.visualstudio.com/', by: 'Microsoft', note: 'The editor used in the chapters.', phase: 1 },
      { title: 'Git', href: 'https://git-scm.com/install/', by: 'git-scm.com', note: 'Keeps the history of your projects.', phase: 1 },
      { title: 'uv', href: 'https://docs.astral.sh/uv/', by: 'Astral', note: 'A fast tool for environments and packages. You can do without it in Phase 01.', phase: 1 },
      { title: 'Python Tutor', href: 'https://pythontutor.com/', by: 'pythontutor.com', note: 'Runs a short program one step at a time and draws its variables. It works in the browser, with nothing to install.', phase: 1 },
    ],
  },
  {
    id: 'documentation',
    title: 'Official documentation',
    intro: 'Use these to look things up. You do not have to read them from start to finish.',
    items: [
      { title: 'The Python Tutorial', href: 'https://docs.python.org/3/tutorial/', by: 'python.org', note: 'A second explanation of most topics in Phase 01.', phase: 1 },
      { title: 'The Python Standard Library', href: 'https://docs.python.org/3/library/index.html', by: 'python.org', note: 'Every module that comes with Python.', phase: 1 },
      { title: 'PEP 8', href: 'https://peps.python.org/pep-0008/', by: 'python.org', note: 'The style guide for Python code.', phase: 1 },
      { title: 'Pro Git', href: 'https://git-scm.com/book/en/v2', by: 'Scott Chacon and Ben Straub', note: 'A complete book about Git, free to read online.', phase: 1 },
      { title: 'pytest', href: 'https://docs.pytest.org/en/stable/', by: 'pytest', note: 'Guides and reference for writing tests.', phase: 1 },
      { title: 'Python Packaging User Guide', href: 'https://packaging.python.org/en/latest/', by: 'Python Packaging Authority', note: 'How to install packages and publish your own.', phase: 1 },
      { title: 'NumPy for absolute beginners', href: 'https://numpy.org/doc/stable/user/absolute_beginners.html', by: 'NumPy', note: 'A first look at arrays, which later phases use everywhere.', phase: 2 },
      { title: 'scikit-learn User Guide', href: 'https://scikit-learn.org/stable/user_guide.html', by: 'scikit-learn', note: 'Explains each machine learning method beside the code that runs it.', phase: 2 },
      { title: 'PyTorch: Learn the Basics', href: 'https://docs.pytorch.org/tutorials/beginner/basics/intro.html', by: 'PyTorch', note: 'Goes through a complete training program, one part at a time.', phase: 3 },
    ],
  },
  {
    id: 'learning',
    title: 'Courses and articles',
    intro: 'Another teacher sometimes makes an idea click. These are free to use.',
    items: [
      { title: '3Blue1Brown: linear algebra', href: 'https://www.3blue1brown.com/?topic=linear-algebra', by: 'Grant Sanderson', note: 'Videos that show vectors and matrices as pictures.', phase: 2 },
      { title: 'Machine Learning Crash Course', href: 'https://developers.google.com/machine-learning/crash-course', by: 'Google', note: 'Short lessons with exercises on the main ideas of machine learning.', phase: 2 },
      { title: '3Blue1Brown: neural networks', href: 'https://www.3blue1brown.com/?topic=neural-networks', by: 'Grant Sanderson', note: 'Videos on how a network learns, and on transformers.', phase: 3 },
      { title: 'Neural Networks: Zero to Hero', href: 'https://karpathy.ai/zero-to-hero.html', by: 'Andrej Karpathy', note: 'Long videos that build networks in code, up to a small GPT.', phase: 3 },
      { title: 'Dive into Deep Learning', href: 'https://d2l.ai/', by: 'Aston Zhang and others', note: 'An online book with mathematics and code you can run.', phase: 3 },
      { title: 'The Illustrated Transformer', href: 'https://jalammar.github.io/illustrated-transformer/', by: 'Jay Alammar', note: 'Explains the transformer with diagrams. Read it before the original paper.', phase: 4 },
      { title: 'LLM Course', href: 'https://huggingface.co/learn/llm-course/chapter1/1', by: 'Hugging Face', note: 'Uses open models in practice, from loading one to training it further.', phase: 4 },
      { title: 'Building effective agents', href: 'https://www.anthropic.com/research/building-effective-agents', by: 'Anthropic', note: 'Common designs for agents, and when a simpler program is enough.', phase: 6 },
      { title: 'OWASP Top 10 for LLM applications', href: 'https://genai.owasp.org/llm-top-10/', by: 'OWASP', note: 'The main security risks in programs that use a language model.', phase: 8 },
    ],
  },
  {
    id: 'papers',
    title: 'Research papers',
    intro: 'These are hard to read without Phase 04. Start with the summary at the top and the figures.',
    items: [
      { title: 'Efficient Estimation of Word Representations in Vector Space', href: 'https://arxiv.org/abs/1301.3781', by: 'Mikolov and others, 2013', note: 'Word2vec: words as lists of numbers that can be compared.', phase: 4 },
      { title: 'Attention Is All You Need', href: 'https://arxiv.org/abs/1706.03762', by: 'Vaswani and others, 2017', note: 'Introduced the transformer.', phase: 4 },
      { title: 'BERT', href: 'https://arxiv.org/abs/1810.04805', by: 'Devlin and others, 2018', note: 'A transformer trained to fill in missing words, using the text on both sides.', phase: 4 },
      { title: 'Language Models are Few-Shot Learners', href: 'https://arxiv.org/abs/2005.14165', by: 'Brown and others, 2020', note: 'GPT-3: a large model that can do a new task after a few examples in the prompt.', phase: 4 },
      { title: 'Training language models to follow instructions with human feedback', href: 'https://arxiv.org/abs/2203.02155', by: 'Ouyang and others, 2022', note: 'InstructGPT: how ratings from people make a model more helpful.', phase: 4 },
      { title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks', href: 'https://arxiv.org/abs/2005.11401', by: 'Lewis and others, 2020', note: 'Gave the method called RAG its name.', phase: 5 },
      { title: 'ReAct', href: 'https://arxiv.org/abs/2210.03629', by: 'Yao and others, 2022', note: 'A model that takes turns between reasoning and using tools.', phase: 6 },
      { title: 'LoRA', href: 'https://arxiv.org/abs/2106.09685', by: 'Hu and others, 2021', note: 'Adapts a large model by training only a small number of added values.', phase: 9 },
    ],
  },
  {
    id: 'code',
    title: 'Code to read',
    intro: 'Reading good code is practice too. Follow one function at a time.',
    items: [
      { title: 'minbpe', href: 'https://github.com/karpathy/minbpe', by: 'Andrej Karpathy', note: 'A short, clean program for splitting text into tokens.', phase: 4 },
      { title: 'LLMs from scratch', href: 'https://github.com/rasbt/LLMs-from-scratch', by: 'Sebastian Raschka', note: 'Builds a GPT-style model step by step in PyTorch. It accompanies a paid book, but you can read the code for free.', phase: 4 },
      { title: 'Transformers', href: 'https://github.com/huggingface/transformers', by: 'Hugging Face', note: 'The library behind many open models. It is large, so look up one model at a time.', phase: 4 },
    ],
  },
];
