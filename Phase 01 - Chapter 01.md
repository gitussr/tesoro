Let's begin with **Phase 01 — Programming Foundations**.

We will write this as actual technical documentation, not short tutorial notes. Each chapter will build on the previous one, with practical examples and progressively harder exercises.

Phase 01 · Chapter 01

# **Introduction to Programming and Python**

**Understanding how computers work, what programming means, and why Python is an excellent language for AI engineering.**

Beginner

Foundation

Estimated 3–4 hours

[Why Learning Python is Essential for Kids in Today's Tech World](https://images.openai.com/static-rsc-4/THRbddIs9OJzIEX19cArq-KN5UcxRymvuwm6th9cbS21ZHhqzuwylSNRsKoEzwrCYv7Pjnm_Wza79LNzyNt6QfJAW7Eqy8laX3aKC8aDaunNiCJDKuHRyvkWCiNypy-t0ChBiBDywwxxc_OGX0hH_6i16h3u0XH2-I0UYBkl8MI?purpose=inline)

[itlearnner.com](https://www.itlearnner.com/blog-article/python-made-fun-a-beginners-guide-for-primary-school-students?utm_source=chatgpt.com)

# **Chapter 01: Introduction to Programming and Python**

## **1.1 — What is a Computer Program?**

Before learning Python, we need to understand something fundamental: **how does a computer know what to do?**

A computer is an electronic machine that processes information and performs operations according to instructions.

However, a computer does not naturally understand human intentions.

For example, imagine telling someone:

"Calculate the total price of three products."

A human can understand this instruction immediately.

A computer needs more precise instructions:

1. Receive the price of the first product.
2. Receive the price of the second product.
3. Receive the price of the third product.
4. Add all three prices.
5. Display the result.

A sequence of instructions written to perform a particular task is called a **computer program**.

### **A simple example**

Suppose we want a computer to calculate the total price of three products.

```python
product_1 = 100
product_2 = 200
product_3 = 300

total = product_1 + product_2 + product_3

print(total)
```

Output:

```plaintext
600
```

Here, we have written a small program that instructs the computer to perform an addition and display its result.

**Remember:** A computer program is not necessarily a complicated application. Even a program containing one instruction can be a computer program.

## **1.2 — What is Programming?**

Programming is the process of designing and writing instructions that tell a computer how to perform specific tasks.

These instructions are written using programming languages.

For example:

- Python
- JavaScript
- Java
- C
- C++
- PHP
- Go

Different programming languages have different syntax, features and use cases.

But they share one fundamental purpose: communicating instructions to a computer.

### **Programming vs Coding**

These terms are often used interchangeably, but they are not exactly the same.

| Programming                               | Coding                                         |
| ----------------------------------------- | ---------------------------------------------- |
| A broader problem-solving process         | Writing instructions in a programming language |
| Includes planning and designing solutions | Focuses on implementation                      |
| Includes testing and debugging            | Includes writing and modifying code            |

Coding is one part of programming.

## **1.3 — How Does a Computer Execute a Program?**

To understand programming properly, we need to understand the basic execution process.

A computer primarily works with machine instructions represented using binary digits:

- `0` — Off
- `1` — On

These binary digits are called bits.

Modern processors execute machine instructions, while programming languages provide developers with more convenient ways to express those instructions.

[Intro to Reverse Engineering | PPTX](https://images.openai.com/static-rsc-4/bhpRPJ4vuV_cGBNv7jA7XCKwglKj3il7wZ8yg30jFKjCoeZQgTQANhdFuJRmgMy6k8CEOuR47MXsnkTagd8t-ArHxm8CK1o3AtqYfAMENbE3gaWeNbxgZq0aIg_BkbYJuZ8lZu8E8Eir72VJbM8IBQa8sfAriMe9PfLgpRJ00fo?purpose=inline)

[slideshare.net](https://www.slideshare.net/slideshow/intro-to-reverse-engineering/256174295?utm_source=chatgpt.com)

A simplified execution process:

1. A developer writes source code.
2. The language implementation processes that code.
3. Instructions are executed by the computer.
4. The computer produces a result.

Different programming languages use different execution mechanisms.

For example:

- C is commonly compiled into machine code.
- Python commonly uses an interpreter implementation that compiles source code into bytecode before execution.
- JavaScript engines use techniques such as interpretation and just-in-time compilation.

We will explore these differences later.

## **1.4 — What is a Programming Language?**

A programming language is a formal language used to express instructions that a computer can process.

Think of human languages.

People communicate using Bengali, English, Hindi and many other languages.

Similarly, developers communicate instructions to computers using programming languages.

Every programming language has rules called **syntax**.

Syntax determines how instructions must be written.

For example, Python uses:

```python
print("Hello World")
```

This is valid Python syntax.

But the following is invalid:

```python
print("Hello World"
```

The closing parenthesis is missing.

The computer reports a syntax error because the instruction is incomplete.

## **1.5 — Introduction to Python**

[File:Python logo and wordmark.svg - Wikimedia Commons](https://images.openai.com/static-rsc-4/Sn1SAMoALx-i_yaCM5X3BCXWJgIM8XI6cSeJqXmsfpHDUXTRtZa2QN6FtvcHsEUXydydVU_9slNIEP6LuAwlu1u7o7t-LAmx2co3t64SLVImmBjlGHVyeD0TT2Fqt0XuRwjjs_TKA_Tj0pSmaW2h5VR9Rr-pL_WAmsK_QKkjtYA?purpose=inline)

[commons.wikimedia.org](https://commons.wikimedia.org/wiki/File%3APython_logo_and_wordmark.svg?utm_source=chatgpt.com)

Python is a high-level, general-purpose programming language known for its readable syntax and extensive ecosystem.

It was created by Guido van Rossum and first released in 1991.

Python is widely used in:

- Artificial intelligence
- Machine learning
- Large Language Models (LLMs)
- Data science
- Web development
- Automation
- Scientific computing
- Software development

### **Why are we choosing Python for LLM Engineering?**

Python has become one of the most important languages in AI engineering because of its ecosystem.

Consider some examples:

| Technology   | Purpose                        |
| ------------ | ------------------------------ |
| NumPy        | Numerical computing            |
| Pandas       | Data manipulation              |
| Scikit-learn | Machine learning               |
| PyTorch      | Deep learning                  |
| Transformers | Working with pretrained models |
| LangChain    | LLM application development    |
| LangGraph    | Stateful agent workflows       |
| FastAPI      | Building backend APIs          |

Python allows us to connect these technologies and build complete AI applications.

## **1.6 — Understanding Python's Main Characteristics**

**1. High-level language**

Python hides many low-level hardware details, allowing developers to focus on solving problems.

**2. Readable syntax**

Python code is designed to be relatively easy to read and understand.

**3. Dynamically typed**

You generally do not need to declare a variable's data type explicitly.

```python
name = "Sage"
age = 20
```

Python determines the types at runtime.

**4. Large ecosystem**

Python provides thousands of libraries and packages for different engineering tasks.

**5. Cross-platform**

Python programs can run on Windows, Linux and macOS, provided the required environment and dependencies are available.

**6. Open source**

Python is available under an open-source license.

## **1.7 — Installing Python and Setting Up the Environment**

Before writing our first program, we need a development environment.

We will use:

- Python — programming language
- VS Code — code editor
- Terminal — executing commands
- Git — version control (introduced in a later chapter)

[Getting Started with Python in VS Code](https://images.openai.com/static-rsc-4/EXL23hKrhnBnujaO1-OO5ka82rg2W7Zwd6IwJ5e_F5QfhN3_AsnjeZ2MG417On-Ke1ibayPhYovw4hoiO2iuhSJg8oBw4H_FPyj2YvI1EwL9WmI6XzfPCvkxpcjUBO9-mNVXTt9gjy3pbF7mgmm0GdqWbg1hYyCuNZuqEltFUZ0?purpose=inline)

[code.visualstudio.com](https://code.visualstudio.com/docs/python/python-tutorial?source=post_page-----afaf148843e3---------------------------------------\&utm_source=chatgpt.com)

### **Step 1: Install Python**

Visit the official website:

[Download Python](https://www.python.org/downloads/?utm_source=chatgpt.com).

Download a stable Python 3 release for your operating system.

On Windows, enable the option to add Python to PATH during installation.

### **Step 2: Verify the installation**

Open your terminal or Windows Command Prompt.

Execute:

```bash
python --version
```

On some systems, use:

```bash
python3 --version
```

You should see a Python version displayed.

### **Step 3: Install VS Code**

Visit:

[Download Visual Studio Code](https://code.visualstudio.com/?utm_source=chatgpt.com).

Install the editor and then install the official Python extension.

### **Step 4: Create your first project**

Create a folder named:

```plaintext
llm-engineering
```

Inside it, create another folder:

```plaintext
phase-01
```

Then create a file:

```plaintext
hello.py
```

Your project structure should look like this:

```plaintext
llm-engineering/
│
└── phase-01/
    │
    └── hello.py
```

### **Step 5: Write your first Python program**

Open `hello.py` and write:

```python
print("Hello, World!")
```

Open the terminal inside VS Code and execute:

```bash
python hello.py
```

Expected output:

```plaintext
Hello, World!
```

First milestone

You have successfully written and executed your first Python program.

## **1.8 — Understanding the print() Function**

Let's understand the instruction we just used.

```python
print("Hello, World!")
```

Here:

- `print` is a built-in Python function.
- `()` contains the information passed to the function.
- `"Hello, World!"` is a string.
- The function displays the supplied value in the output.

Try these examples:

```python
print("Welcome to LLM Engineering")

print(100)

print(10 + 20)

print("Python" + " Programming")
```

Output:

```plaintext
Welcome to LLM Engineering
100
30
Python Programming
```

Notice that Python can display text, numbers and calculated results.

## **1.9 — Understanding Comments**

Comments are notes written inside source code for developers.

Python ignores comments during normal execution.

A single-line comment begins with `#`.

```python
# This is my first Python program

print("Hello, World!")
```

Comments help explain why particular code exists.

For example:

```python
# Calculate the total price
price = 500
quantity = 3

total = price * quantity

# Display the result
print(total)
```

Output:

```plaintext
1500
```

Use comments to explain important decisions, not to repeat what obvious code already says.

## **1.10 — Common Beginner Mistakes**

| Mistake                     | Explanation                                            |
| --------------------------- | ------------------------------------------------------ |
| Missing quotation marks     | Text strings require matching quotation marks          |
| Missing parentheses         | Function calls need correctly matched parentheses      |
| Incorrect indentation       | Python uses indentation to define code blocks          |
| Wrong file extension        | Python source files commonly use `.py`                 |
| Incorrect terminal location | Commands may fail if executed from the wrong directory |
| Python not in PATH          | The terminal may not recognize the Python command      |

Example of an error:

```python
print("Hello World)
```

Correct version:

```python
print("Hello World")
```

# **1.11 — Practical Exercises**

Try these exercises without copying the earlier examples.

**Exercise 1:** Write a program that displays your name.

**Exercise 2:** Display the following information using separate print statements:

- Your name
- Your learning goal
- Your programming language

**Exercise 3:** Calculate the sum of 125, 250 and 375.

**Exercise 4:** Display this sentence:

`I am learning Python for LLM Engineering.`

**Exercise 5:** Write a program with three comments explaining what each section does.

## **1.12 — Chapter Checkpoint**

Before moving forward, make sure you can explain:

- What is a computer program?
- What is programming?
- What is a programming language?
- What is source code?
- What is Python?
- Why is Python useful for AI engineering?
- What is the purpose of the `print()` function?
- What is the difference between code and comments?

## **1.13 — Further Reading**

Use official documentation as your primary reference.

1. [Official Python Tutorial](https://docs.python.org/3/tutorial/?utm_source=chatgpt.com)
2. [About Python](https://www.python.org/about/?utm_source=chatgpt.com)
3. [Python in VS Code](https://code.visualstudio.com/docs/python/python-tutorial?utm_source=chatgpt.com)
4. [PEP 8 — Python Code Style Guide](https://peps.python.org/pep-0008/?utm_source=chatgpt.com)

Chapter 01 completed

## **What comes next?**

**Chapter 02 — Python Variables, Data Types and Operators**

We will explore how Python stores information, how variables work in memory, the different data types, and how operators perform calculations and comparisons.

Roadmap position: Phase 01 · Week 1

**Editorial note:** This is our first content draft. Before publishing, we should technically review code examples, verify external references and add original diagrams where they improve understanding.