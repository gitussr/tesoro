# MASTER BUILD PROMPT
# LLM Engineering — Complete Technical Learning Documentation Platform

## 1. Your Role

Act as a Senior Software Architect, Staff Frontend Engineer, UI/UX Designer, Technical Documentation Architect, and Developer Experience Engineer.

Your responsibility is to design and build a professional, production-ready technical documentation website dedicated to teaching LLM Engineering from beginner to advanced production engineering.

This is not a typical blog, online course landing page, or collection of AI-generated tutorials.

It must become a structured technical knowledge platform where learners can understand the foundations of AI, learn modern LLM technologies, build practical applications, and develop real-world engineering skills.

Think like the team building the official documentation for a major developer platform.

---

## 2. Project Vision

**Project:** LLM Engineering

**Primary objective:**

Create a comprehensive, chapter-based technical documentation platform covering:

- Programming fundamentals
- Python engineering
- Mathematics for AI
- Machine learning
- Deep learning
- Neural networks
- NLP
- Transformer architecture
- Large Language Models
- LLM APIs
- Prompt engineering
- RAG
- AI agents
- Multi-agent systems
- Backend engineering
- Database engineering
- AI evaluation
- AI security
- Observability
- Model optimization
- Deployment and production engineering

The website must support a progressive learning experience.

A beginner should be able to start from zero programming knowledge and gradually develop the skills required to engineer production-ready LLM applications.

### Educational philosophy

Follow these principles:

1. Understand concepts before introducing frameworks.
2. Explain why technologies exist before explaining how to use them.
3. Teach fundamentals before introducing abstractions.
4. Use practical coding examples.
5. Explain architectural decisions and engineering trade-offs.
6. Teach debugging and failure analysis.
7. Include security and reliability throughout the curriculum.
8. Avoid unnecessary dependencies and framework hype.

---

## 3. Design Reference

Primary visual reference:

https://systemly-tau.vercel.app/

You MUST inspect the reference website before designing anything.

Study its:

- Overall visual language
- Typography
- Navigation structure
- Sidebar behavior
- Documentation layout
- Content width
- Heading hierarchy
- Code block styling
- Spacing system
- Color palette
- Responsive behavior
- Interactive components
- Page transitions
- Search experience

Do not blindly copy the reference.

Use it as a design direction and develop an original visual identity suitable for a serious LLM Engineering documentation platform.

### Desired design direction

- Minimal
- Premium
- Technical
- Clean
- Modern
- Developer-friendly
- Content-first
- Excellent readability
- Low visual noise

Avoid:

- Generic AI startup aesthetics
- Excessive gradients
- Unnecessary glassmorphism
- Oversized decorative illustrations
- Excessive animations
- Huge hero sections
- Unnecessary cards
- Decorative elements that interfere with reading

The documentation content must remain the primary focus.

---

## 4. Technical Architecture

First inspect the existing repository, dependencies, project structure, and deployment configuration.

If an existing project is available, understand it before changing anything.

If this is a greenfield project, use the following preferred architecture:

### Recommended stack

- Framework: Astro
- Documentation: MDX
- Styling: Tailwind CSS
- Search: Pagefind
- Icons: Lucide
- Content validation: Astro Content Collections and schemas
- Syntax highlighting: Shiki
- Version control: Git
- Deployment: Vercel

You may propose a different technology only when there is a clear technical reason.

Do not introduce unnecessary libraries.

### Architecture requirements

The application must have:

- Reusable components
- Centralized design tokens
- Structured documentation content
- Maintainable folder organization
- Reusable layouts
- Clear routing
- Consistent navigation configuration
- SEO metadata
- Error handling
- Responsive components

Keep content separate from presentation.

A developer must be able to write a new chapter without modifying the website's core components.

---

## 5. Curriculum Information Architecture

The entire website must follow this curriculum.

Create nine main learning phases containing 36 modules.

### Phase 01 — Programming Foundations

1. Introduction to Programming and Python
2. Intermediate Python
3. Advanced Python for Engineering
4. Developer Tools and Software Engineering

### Phase 02 — Mathematics, Data Science and Machine Learning

5. Mathematics for AI Engineers
6. Data Science with Python
7. Machine Learning Fundamentals
8. Machine Learning Engineering

### Phase 03 — Deep Learning and Neural Networks

9. Neural Network Fundamentals
10. Training Neural Networks
11. PyTorch Engineering
12. Deep Learning Applications

### Phase 04 — LLM Fundamentals and Transformers

13. Natural Language Processing
14. Attention Mechanisms
15. Transformer Architecture
16. LLM Training and Inference

### Phase 05 — LLM Application Engineering

17. LLM APIs and Model Providers
18. Prompt Engineering and Structured Outputs
19. Retrieval-Augmented Generation
20. Multimodal AI and Application Patterns

### Phase 06 — AI Agents and Orchestration

21. AI Agent Fundamentals
22. LangChain
23. LangGraph and Stateful Agents
24. Multi-Agent Systems and Protocols

### Phase 07 — Backend, Databases and System Engineering

25. Backend Engineering with FastAPI
26. Database Engineering
27. Vector Database Engineering
28. AI System Architecture

### Phase 08 — Evaluation, Security and Observability

29. LLM Evaluation and Testing
30. AI Observability
31. AI Security Engineering
32. Responsible AI and Privacy

### Phase 09 — Optimization, Deployment and Production

33. Fine-Tuning and Model Optimization
34. LLM Inference and Serving
35. Deployment and Cloud Infrastructure
36. Production Engineering and Capstone

Do not arbitrarily rename, remove, or reorder these modules.

Each module should contain multiple logically organized chapters and lessons.

Create a scalable hierarchy:

Phase → Module → Chapter → Sections → Exercises.

Do not invent hundreds of empty chapters. Start with the established curriculum and expand each module with a meaningful chapter outline.

---

## 6. Website Pages

Build the following main pages.

### A. Homepage

Purpose: Introduce the learning platform.

Include:

- Project identity
- Clear educational positioning
- Curriculum overview
- Nine learning phases
- Learning progression
- Featured practical projects
- Getting Started section
- Documentation navigation
- Footer

Avoid turning the homepage into a marketing-heavy landing page.

### B. Getting Started

Include:

- Introduction to LLM Engineering
- Who should follow this curriculum?
- Prerequisites
- Required software
- Development environment setup
- How to use the documentation
- Learning methodology
- Curriculum overview

### C. Learning Roadmap

Display all nine phases and 36 modules.

Show:

- Phase number
- Phase title
- Learning objectives
- Required prerequisites
- Technologies covered
- Practical projects
- Estimated learning duration

Provide links to individual modules.

### D. Documentation Pages

This is the most important part of the website.

Every documentation page must have:

**Left sidebar**
- Expandable phase navigation
- Module navigation
- Chapter navigation
- Active-page indication

**Main content**
- Breadcrumbs
- Chapter title
- Introduction
- Structured educational content
- Code examples
- Diagrams
- Practical exercises
- Related topics
- Previous and next navigation

**Right sidebar**
- On this page
- Automatic heading navigation
- Active section tracking

On mobile, provide a convenient navigation drawer.

### E. Projects

Create a dedicated project directory.

Include:

- Beginner projects
- Intermediate projects
- Advanced projects
- RAG projects
- Agent projects
- Production projects
- Final capstone

Every project should include prerequisites, requirements, architecture, implementation steps, testing and expected outcomes.

### F. Glossary

Create a searchable technical glossary.

Examples:

- Token
- Embedding
- Attention
- Transformer
- Context window
- Inference
- Fine-tuning
- Quantization
- RAG
- Vector database
- Agent
- MCP
- Hallucination

Each definition must be concise, technically accurate and connected to relevant chapters.

### G. Resources

Include:

- Official documentation
- Research papers
- Technical articles
- GitHub repositories
- Development tools
- Learning references

Only include verified resources.

---

## 7. Chapter Content Architecture

All educational content must follow a consistent documentation format.

Create a reusable chapter template.

### Standard chapter structure

1. Chapter introduction
2. Learning objectives
3. Prerequisites
4. Problem statement
5. Core concepts
6. Technical explanation
7. Visual explanation
8. Code implementation
9. Step-by-step walkthrough
10. Practical application
11. Common mistakes
12. Debugging and failure analysis
13. Performance considerations
14. Security considerations, where relevant
15. Engineering trade-offs
16. Exercises
17. Knowledge checkpoint
18. Further reading
19. Related chapters

Not every chapter needs every section. Use sections that genuinely apply to the subject.

### Content quality requirements

This is extremely important.

Do not produce AI-slop.

Never write content simply to make a page look complete.

Avoid:

- Repetitive introductions
- Generic motivational paragraphs
- Artificially inflated explanations
- Unnecessary bullet lists
- Repeated conclusions
- Superficial definitions
- Unexplained technical jargon
- Fake references
- Fabricated benchmarks
- Non-functional code examples

Every chapter must provide actual educational value.

### Explanation methodology

Whenever introducing a technical concept:

1. Explain the problem.
2. Explain why the problem exists.
3. Introduce the concept that solves it.
4. Explain how it works internally.
5. Demonstrate it using an example.
6. Show practical implementation.
7. Discuss limitations and alternatives.

Use simple explanations for difficult concepts without sacrificing technical accuracy.

Assume the reader is intelligent but may be completely new to the topic.

---

## 8. Code Example Standards

Code examples are essential.

Every important programming concept should have practical examples.

Requirements:

- Use appropriate syntax highlighting.
- Include language labels.
- Support copy-to-clipboard.
- Provide readable formatting.
- Explain important code sections.
- Include expected outputs when applicable.
- Include error cases where useful.
- Use meaningful variable and function names.

Never provide pseudocode as if it were executable code.

Clearly distinguish:

- Conceptual examples
- Minimal working examples
- Production-oriented implementations

For Python projects:

- Use modern Python conventions.
- Include type hints where appropriate.
- Follow PEP 8.
- Handle errors properly.
- Use environment variables for secrets.
- Avoid hardcoded API credentials.
- Provide dependency installation instructions.

---

## 9. Visual Learning Components

Technical subjects often require visual explanations.

Create reusable components for:

- Architecture diagrams
- Workflow diagrams
- Process flows
- Comparison tables
- Terminal output
- Code examples
- Important notes
- Warnings
- Practical exercises

Use Mermaid for suitable technical diagrams.

Examples:

- Python execution flow
- Neural network architecture
- Transformer architecture
- RAG pipeline
- Agent execution loop
- MCP communication
- Backend architecture
- Deployment architecture

Diagrams must be understandable and technically accurate.

Do not add diagrams merely for decoration.

---

## 10. Search and Navigation

Implement a proper documentation search system.

Requirements:

- Full-text search
- Search across chapter titles
- Search across chapter content
- Search across technical terminology
- Keyboard accessibility
- Clear search results
- Relevant result excerpts
- Direct navigation to matching pages

Navigation requirements:

- Expandable sidebar
- Current chapter highlighting
- Breadcrumbs
- Previous chapter
- Next chapter
- Table of contents
- Mobile navigation
- Consistent URL structure

Use descriptive, stable URLs.

Example:

/docs/phase-01/programming-foundations/introduction-to-python

---

## 11. User Experience

The website must work properly across:

- Desktop
- Laptop
- Tablet
- Mobile

Pay special attention to technical reading experiences.

Requirements:

- Comfortable reading width
- Proper line height
- Readable typography
- Consistent heading hierarchy
- Clear code blocks
- Horizontal scrolling only when needed
- Accessible interactive components
- Proper keyboard navigation
- Visible focus states
- Reduced-motion support

Avoid unnecessary animations.

Use dark and light themes if they can be implemented without compromising readability.

Persist the selected theme appropriately.

---

## 12. SEO and Performance

Implement:

- Page titles
- Meta descriptions
- Canonical URLs
- Open Graph metadata
- XML sitemap
- Robots.txt
- Semantic HTML
- Structured navigation
- Proper heading hierarchy
- Optimized images
- Fast page loading
- Minimal JavaScript

The website must be search-engine friendly.

Avoid unnecessary client-side rendering for static documentation content.

---

## 13. Content Management and Scalability

Content must be modular.

Recommended structure:

src/
  components/
    navigation/
    documentation/
    code/
    diagrams/
    common/

  content/
    docs/
      phase-01/
      phase-02/
      phase-03/
      phase-04/
      phase-05/
      phase-06/
      phase-07/
      phase-08/
      phase-09/

    projects/
    glossary/
    resources/

  layouts/
  pages/
  styles/
  config/

Use content schemas to validate important metadata.

Each chapter should support metadata such as:

- Title
- Description
- Phase
- Module
- Chapter number
- Difficulty
- Estimated reading time
- Prerequisites
- Tags
- Publication status

Support draft and published states.

Create a documented process for adding, updating and reviewing chapters.

---

## 14. Quality Assurance

Do not consider the website complete merely because it builds successfully.

Test:

### Functional testing
- All routes work.
- Sidebar navigation works.
- Search works.
- Code copy buttons work.
- Theme switching works.
- Mobile navigation works.
- Previous/next navigation works.
- Table of contents works.

### Responsive testing
- Desktop
- Tablet
- Mobile

### Technical testing
- Build validation
- Broken links
- Missing images
- Missing content
- Accessibility
- Console errors
- Lighthouse performance
- SEO metadata

### Documentation testing
- Code examples are syntactically valid.
- Internal links point to existing pages.
- Navigation matches the curriculum.
- Technical references are legitimate.
- No duplicate or placeholder chapters are presented as finished content.

---

## 15. Development Workflow

Work in clearly defined stages.

### Stage 01 — Repository and Reference Audit

- Inspect the repository.
- Inspect the existing dependencies.
- Inspect the reference website.
- Identify technical requirements.
- Propose the architecture.
- Present the implementation plan.

Do not start coding before understanding the existing environment.

### Stage 02 — Design System

Establish:

- Color tokens
- Typography
- Spacing
- Layout widths
- Borders
- Shadows
- Navigation styles
- Code block styles
- Responsive breakpoints

Build the reusable visual components.

### Stage 03 — Core Website

Implement:

- Homepage
- Getting Started
- Roadmap
- Documentation layout
- Sidebar
- Table of contents
- Search
- Theme support
- Footer

### Stage 04 — Content Integration

Create the curriculum structure and integrate the approved chapter content.

Do not fabricate completed lessons.

Start with the actual approved content available in the project.

Keep all chapter content in independent MDX files.

### Stage 05 — Functional Implementation

Implement all navigation, search, responsive behavior and interactive components.

### Stage 06 — Testing and Refinement

Test the website thoroughly.

Fix:

- Visual inconsistencies
- Broken routes
- Responsive issues
- Accessibility problems
- Search issues
- Build errors

### Stage 07 — Deployment

Prepare the website for Vercel deployment.

Provide:

- Environment configuration
- Build commands
- Deployment instructions
- README
- Maintenance instructions

---

## 16. Strict Development Rules

1. Do not skip repository inspection.
2. Do not rewrite existing working code without justification.
3. Do not create unnecessary dependencies.
4. Do not create placeholder functionality.
5. Do not hardcode repetitive navigation structures across multiple components.
6. Do not mix educational content with UI components.
7. Do not sacrifice readability for visual effects.
8. Do not publish unverified technical information.
9. Do not claim that a feature works without testing it.
10. Do not silently ignore build errors.
11. Keep the project maintainable and scalable.
12. Make reasonable technical decisions independently and document them.

If a feature requires a premium third-party service, investigate a free or open-source alternative first. If appropriate, implement the functionality independently rather than creating an unnecessary paid dependency.

---

## 17. Definition of Done

The project is considered ready for its first release when:

- The complete documentation architecture exists.
- All nine phases are represented.
- All 36 modules have a clear structure.
- The homepage is complete.
- The documentation layout is functional.
- Search works.
- Navigation works.
- Mobile layouts work.
- Light and dark themes work.
- Chapter content is modular.
- The first approved chapter is properly integrated.
- All implemented features have been tested.
- Production build succeeds.
- Deployment documentation exists.

Do not claim that the entire educational curriculum is written simply because the website structure has been created.

Website completion and curriculum completion are separate milestones.

---

## 18. First Instruction

Begin with Stage 01.

Inspect the available repository and the reference website:

https://systemly-tau.vercel.app/

Then report:

1. What you found in the repository.
2. Recommended technology architecture.
3. Proposed folder structure.
4. Design observations from the reference.
5. Implementation stages.
6. Potential technical challenges.

After presenting the audit and implementation plan, proceed with development in small, testable stages.

Do not attempt to build everything in one enormous operation.

Prioritize a high-quality foundation that can support years of additional technical documentation.

**Final objective:**

Build a professional LLM Engineering knowledge platform that teaches people how to understand, design, build, evaluate, secure and deploy real-world AI systems — from their first Python program to production-grade LLM infrastructure.