# Chapter 02: Python Variables, Data Types and Operators

**Phase 01 --- Programming Foundations**\
**Module 01 --- Introduction to Programming and Python**\
**Level:** Beginner\
**Estimated study time:** 3--4 hours

------------------------------------------------------------------------

## Learning objectives

By the end of this chapter, you should be able to:

-   Explain what a variable is and why programs use variables.
-   Create variables and assign values to them.
-   Identify Python's fundamental built-in data types.
-   Check and convert data types.
-   Use arithmetic, comparison, logical and assignment operators.
-   Understand the difference between `=` and `==`.
-   Read and fix common errors involving variables, types and operators.

## Prerequisites

You should be familiar with:

-   Running a Python file.
-   The `print()` function.
-   Basic comments and Python syntax.

If you have not completed Chapter 01, start there first.

------------------------------------------------------------------------

## 2.1 What is a variable?

A program often needs to remember information while it runs. For
example, a shopping application may need to work with a product name,
its price and the quantity ordered.

A **variable** is a name that refers to a value in a program.

``` python
product_name = "Notebook"
price = 50
quantity = 3

print(product_name)
print(price)
print(quantity)
```

Output:

``` text
Notebook
50
3
```

Here:

-   `product_name` refers to the string `"Notebook"`.
-   `price` refers to the integer `50`.
-   `quantity` refers to the integer `3`.

The names make the program easier to understand than using unexplained
values throughout the code.

### A useful mental model

Think of a variable as a labelled reference to a value. The label helps
you refer to that value later.

This is a useful beginner model, but Python's actual variable behaviour
is more accurately described in terms of names and objects: a name is
bound to an object. Assignment does not mean that Python creates a
permanently fixed box for a value.

------------------------------------------------------------------------

## 2.2 Creating and assigning variables

In Python, create a variable by writing a name, an equals sign (`=`),
and a value.

``` python
course = "LLM Engineering"
duration_weeks = 36
is_beginner_friendly = True
```

This operation is called **assignment**.

The equals sign in an assignment statement means "assign this value to
this name." It does not mean "check whether both sides are equal."

``` python
score = 95
```

Python evaluates the expression on the right and binds the name `score`
to the resulting value.

### Reassigning a variable

A variable name can be assigned a different value later.

``` python
status = "Beginner"
print(status)

status = "Intermediate"
print(status)
```

Output:

``` text
Beginner
Intermediate
```

The second assignment changes what the name `status` refers to.

### Assigning one variable to another

``` python
first_number = 10
second_number = first_number

print(second_number)
```

Output:

``` text
10
```

The value referred to by `first_number` is also assigned to
`second_number`.

For immutable values such as integers and strings, later assigning a new
value to one name does not change the other name.

------------------------------------------------------------------------

## 2.3 Rules for naming variables

Python allows letters, digits and underscores in variable names, but
there are rules.

### Valid variable names

``` python
name = "Sage"
student_age = 18
price2 = 250
_total = 500
```

### Invalid variable names

``` python
# 2price = 250       # Cannot begin with a digit
# student age = 18   # Spaces are not allowed
# class = "Python"   # Reserved keyword
```

### Important naming rules

1.  A variable name must begin with a letter or underscore.
2.  It cannot begin with a digit.
3.  It may contain letters, digits and underscores.
4.  Spaces and hyphens are not allowed.
5.  Python keywords cannot be used as variable names.
6.  Variable names are case-sensitive.

For example:

``` python
name = "Asha"
Name = "Ravi"

print(name)
print(Name)
```

Output:

``` text
Asha
Ravi
```

`name` and `Name` are two different names.

### Python naming convention

Python developers commonly use **snake_case** for variable and function
names.

``` python
student_name = "Asha"
total_price = 750
number_of_students = 25
```

Choose descriptive names. Prefer `total_price` over `tp` when the longer
name makes the code clearer.

For the official style recommendations, see [PEP 8 --- Naming
Conventions](https://peps.python.org/pep-0008/#naming-conventions).

------------------------------------------------------------------------

## 2.4 What are data types?

A **data type** describes the kind of value an object represents and the
operations that can be performed with it.

For example:

-   `"Hello"` is text.
-   `25` is an integer.
-   `19.5` is a floating-point number.
-   `True` is a Boolean value.

Python is dynamically typed. You do not normally write a type
declaration before assigning a variable. Python determines an object's
type at runtime.

``` python
student_name = "Asha"
student_age = 18
course_fee = 2500.50
is_enrolled = True
```

The values have different types even though the assignment syntax is
similar.

## 2.5 Python's fundamental built-in data types

The following types are especially important when beginning Python.

### 1. Integer (`int`)

An integer is a whole number without a decimal point.

``` python
age = 18
number_of_books = 5
temperature = -3

print(age)
print(type(age))
```

Output:

``` text
18
<class 'int'>
```

Integers can be positive, negative or zero.

### 2. Floating-point number (`float`)

A float represents a number with a decimal point.

``` python
price = 49.99
height = 1.75
temperature = -2.5

print(price)
print(type(price))
```

Output:

``` text
49.99
<class 'float'>
```

Floating-point numbers are useful for measurements and many
calculations. Because computers represent many decimal fractions
approximately in binary, some calculations can produce small rounding
differences.

For example:

``` python
print(0.1 + 0.2)
```

A typical result is:

``` text
0.30000000000000004
```

This is a floating-point representation effect, not a Python arithmetic
mistake. For exact decimal arithmetic, such as some financial
calculations, Python provides the `decimal` module.

### 3. String (`str`)

A string is a sequence of characters used to represent text.

Strings can be written using single quotes or double quotes.

``` python
name = "Asha"
city = 'Kolkata'
message = "Welcome to Python"

print(name)
print(type(name))
```

Output:

``` text
Asha
<class 'str'>
```

Both quote styles are valid. Use the style that makes the string easiest
to write and read.

You can also use triple quotes for strings that span multiple lines.

``` python
message = """Welcome to
LLM Engineering."""

print(message)
```

### 4. Boolean (`bool`)

A Boolean represents one of two values:

-   `True`
-   `False`

The first letter must be capitalized.

``` python
is_logged_in = True
has_permission = False

print(is_logged_in)
print(type(is_logged_in))
```

Output:

``` text
True
<class 'bool'>
```

Booleans are commonly used in conditions and logical operations.

### 5. None (`NoneType`)

Python uses `None` to represent the absence of a value or a value that
has not been provided.

``` python
middle_name = None

print(middle_name)
print(type(middle_name))
```

Output:

``` text
None
<class 'NoneType'>
```

`None` is not the same as `0`, `False` or an empty string.

### Other important built-in types

Python also provides collection types. We will study them in more detail
in a later chapter.

  Type      Example              Typical use
  --------- -------------------- ----------------------------------
  `list`    `[10, 20, 30]`       Ordered, changeable collection
  `tuple`   `(10, 20, 30)`       Ordered, unchangeable collection
  `set`     `{10, 20, 30}`       Collection of unique elements
  `dict`    `{"name": "Asha"}`   Key-value mapping

------------------------------------------------------------------------

## 2.6 Checking a value's data type with `type()`

Python provides the built-in `type()` function to inspect an object's
type.

``` python
name = "Sage"
age = 20
price = 99.50
is_active = True

print(type(name))
print(type(age))
print(type(price))
print(type(is_active))
```

Output:

``` text
<class 'str'>
<class 'int'>
<class 'float'>
<class 'bool'>
```

This is useful when debugging a program or checking data received from
an API.

For example, a value that looks like a number may actually be text:

``` python
age = "20"

print(type(age))
```

Output:

``` text
<class 'str'>
```

The quotation marks make `"20"` a string, not an integer.

------------------------------------------------------------------------

## 2.7 Type conversion

Sometimes a program needs to convert a value from one data type to
another. This process is called **type conversion** or **type casting**.

Python provides functions such as:

-   `int()`
-   `float()`
-   `str()`
-   `bool()`

### Convert a string to an integer

``` python
age_text = "20"
age_number = int(age_text)

print(age_number)
print(type(age_number))
```

Output:

``` text
20
<class 'int'>
```

### Convert an integer to a float

``` python
price = 100
price_with_decimal = float(price)

print(price_with_decimal)
```

Output:

``` text
100.0
```

### Convert a number to a string

``` python
age = 20
message = "My age is " + str(age)

print(message)
```

Output:

``` text
My age is 20
```

### Convert a value to a Boolean

``` python
print(bool(1))
print(bool(0))
print(bool(""))
print(bool("Python"))
```

Output:

``` text
True
False
False
True
```

In Python, values such as `0`, `None` and empty collections are false in
a Boolean context. Most other values are true.

### Conversion can fail

Not every value can be converted successfully.

``` python
age = int("twenty")
```

This raises a `ValueError` because `"twenty"` is not a valid integer
representation.

When converting user input or external data, validate it and handle
possible errors rather than assuming conversion will always succeed.

------------------------------------------------------------------------

## 2.8 Understanding operators

An **operator** is a symbol or keyword that performs an operation on one
or more values.

For example:

``` python
total = 10 + 20
```

Here, `+` is an arithmetic operator.

Python has several operator categories:

1.  Arithmetic operators
2.  Comparison operators
3.  Logical operators
4.  Assignment operators
5.  Membership operators
6.  Identity operators
7.  Bitwise operators

We will begin with the operators most frequently used in everyday Python
programs.

## 2.9 Arithmetic operators

Arithmetic operators perform mathematical calculations.

  Operator   Meaning               Example     Result
  ---------- --------------------- ----------- --------
  `+`        Addition              `10 + 5`    `15`
  `-`        Subtraction           `10 - 5`    `5`
  `*`        Multiplication        `10 * 5`    `50`
  `/`        Division              `10 / 5`    `2.0`
  `//`       Floor division        `11 // 5`   `2`
  `%`        Modulus (remainder)   `11 % 5`    `1`
  `**`       Exponentiation        `2 ** 3`    `8`

### Addition

``` python
first_number = 10
second_number = 20

result = first_number + second_number

print(result)
```

Output:

``` text
30
```

### Subtraction

``` python
price = 500
discount = 100

final_price = price - discount

print(final_price)
```

Output:

``` text
400
```

### Multiplication

``` python
price = 50
quantity = 4

total = price * quantity

print(total)
```

Output:

``` text
200
```

### Division

``` python
total_marks = 450
subjects = 5

average = total_marks / subjects

print(average)
```

Output:

``` text
90.0
```

The `/` operator produces a floating-point result, including when the
division has no remainder.

### Floor division

Floor division divides two numbers and rounds the result down to the
nearest integer.

``` python
print(11 // 5)
print(-11 // 5)
```

Output:

``` text
2
-3
```

Notice that floor division rounds down, rather than simply removing the
decimal part.

### Modulus

The modulus operator (`%`) gives the remainder after division.

``` python
print(11 % 5)
```

Output:

``` text
1
```

A common use is checking whether a number is even or odd.

``` python
number = 12

if number % 2 == 0:
    print("Even number")
else:
    print("Odd number")
```

### Exponentiation

The exponentiation operator (`**`) raises a number to a power.

``` python
print(2 ** 3)
print(5 ** 2)
```

Output:

``` text
8
25
```

------------------------------------------------------------------------

## 2.10 Operator precedence

An expression can contain several operators. Python follows rules called
**operator precedence** to determine the order of evaluation.

For example:

``` python
result = 10 + 5 * 2

print(result)
```

Output:

``` text
20
```

Multiplication happens before addition.

Parentheses can make the intended order explicit:

``` python
result = (10 + 5) * 2

print(result)
```

Output:

``` text
30
```

A useful simplified order is:

1.  Parentheses
2.  Exponentiation
3.  Multiplication, division, floor division and modulus
4.  Addition and subtraction
5.  Comparisons
6.  Logical `not`
7.  Logical `and`
8.  Logical `or`

When an expression is difficult to read, use parentheses instead of
relying on memory.

For the full rules, see [Python's official operator precedence
reference](https://docs.python.org/3/reference/expressions.html#operator-precedence).

------------------------------------------------------------------------

## 2.11 Comparison operators

Comparison operators compare two values and produce a Boolean result:
`True` or `False`.

  Operator   Meaning                    Example      Result
  ---------- -------------------------- ------------ --------
  `==`       Equal to                   `10 == 10`   `True`
  `!=`       Not equal to               `10 != 5`    `True`
  `>`        Greater than               `10 > 5`     `True`
  `<`        Less than                  `5 < 10`     `True`
  `>=`       Greater than or equal to   `10 >= 10`   `True`
  `<=`       Less than or equal to      `5 <= 10`    `True`

Example:

``` python
age = 20

print(age == 20)
print(age > 18)
print(age < 18)
```

Output:

``` text
True
True
False
```

### Important: `=` vs `==`

These two operators have different purposes.

  Operator   Purpose
  ---------- -------------------------------------
  `=`        Assigns a value to a name
  `==`       Checks whether two values are equal

``` python
age = 20

print(age == 20)
```

The first line assigns `20` to `age`. The second checks whether `age`
equals `20`.

------------------------------------------------------------------------

## 2.12 Logical operators

Logical operators combine or reverse Boolean conditions.

Python has three main logical operators:

-   `and`
-   `or`
-   `not`

### The `and` operator

`and` evaluates to true when both conditions are true.

``` python
age = 20
has_id = True

can_enter = age >= 18 and has_id

print(can_enter)
```

Output:

``` text
True
```

If either condition is false, the combined condition is false.

### The `or` operator

`or` evaluates to true when at least one condition is true.

``` python
is_weekend = False
is_holiday = True

can_rest = is_weekend or is_holiday

print(can_rest)
```

Output:

``` text
True
```

### The `not` operator

`not` reverses a Boolean value.

``` python
is_logged_in = False

print(not is_logged_in)
```

Output:

``` text
True
```

### Truth tables

  A       B       A and B   A or B
  ------- ------- --------- --------
  True    True    True      True
  True    False   False     True
  False   True    False     True
  False   False   False     False

For `not`:

  A       not A
  ------- -------
  True    False
  False   True

Python's `and` and `or` operators can return one of their operands, not
necessarily a Boolean object. They also use short-circuit evaluation:
the second operand may not be evaluated when the first operand already
determines the result.

------------------------------------------------------------------------

## 2.13 Assignment operators

Assignment operators assign values to variables. Some also perform a
calculation before assigning the result.

  Operator   Example     Equivalent operation
  ---------- ----------- ----------------------
  `=`        `x = 10`    Assign `10` to `x`
  `+=`       `x += 5`    `x = x + 5`
  `-=`       `x -= 5`    `x = x - 5`
  `*=`       `x *= 5`    `x = x * 5`
  `/=`       `x /= 5`    `x = x / 5`
  `//=`      `x //= 5`   `x = x // 5`
  `%=`       `x %= 5`    `x = x % 5`
  `**=`      `x **= 2`   `x = x ** 2`

Example:

``` python
score = 50

score += 10

print(score)
```

Output:

``` text
60
```

The statement `score += 10` adds ten to the current value and assigns
the result back to `score`.

------------------------------------------------------------------------

## 2.14 Membership operators

Membership operators check whether a value exists inside a sequence or
collection.

Python provides:

-   `in`
-   `not in`

Example:

``` python
languages = ["Python", "JavaScript", "Java"]

print("Python" in languages)
print("PHP" in languages)
print("PHP" not in languages)
```

Output:

``` text
True
False
True
```

Membership checks are useful when validating input or checking whether a
collection contains a particular item.

------------------------------------------------------------------------

## 2.15 Identity operators

Identity operators check whether two names refer to the same object.

Python provides:

-   `is`
-   `is not`

Example:

``` python
first_value = None

print(first_value is None)
```

Output:

``` text
True
```

Use `is None` and `is not None` when checking for `None`.

Do not confuse identity with equality:

-   `==` checks whether values are equal.
-   `is` checks whether two references point to the same object.

Two separate objects can contain equal values without being the same
object.

------------------------------------------------------------------------

## 2.16 Bitwise operators

Bitwise operators work on the individual bits of integer values.

The main bitwise operators are:

  Operator   Meaning
  ---------- -------------
  `&`        Bitwise AND
  `\|`       Bitwise OR
  `^`        Bitwise XOR
  `~`        Bitwise NOT
  `<<`       Left shift
  `>>`       Right shift

For example:

``` python
first_number = 5
second_number = 3

print(first_number & second_number)
print(first_number | second_number)
```

Output:

``` text
1
7
```

Binary representation:

``` text
5 = 0101
3 = 0011
```

Bitwise AND:

``` text
0101
0011
----
0001 = 1
```

Bitwise operators are useful in areas such as low-level programming,
flags and binary data processing. They are not needed for most
beginner-level application code, but you should recognize them.

------------------------------------------------------------------------

## 2.17 Combining variables and operators in a practical program

Let's build a small shopping bill calculator.

### Requirement

A customer purchases three notebooks.

-   Price per notebook: 50
-   Quantity: 3
-   Discount: 20

Calculate the subtotal, discount and final amount.

### Implementation

``` python
product_name = "Notebook"
price = 50
quantity = 3
discount = 20

subtotal = price * quantity
final_amount = subtotal - discount

print("Product:", product_name)
print("Price:", price)
print("Quantity:", quantity)
print("Subtotal:", subtotal)
print("Discount:", discount)
print("Final Amount:", final_amount)
```

Output:

``` text
Product: Notebook
Price: 50
Quantity: 3
Subtotal: 150
Discount: 20
Final Amount: 130
```

### Understanding the program

1.  We store the product name in a string variable.
2.  We store the price and quantity as integers.
3.  We calculate the subtotal using multiplication.
4.  We subtract the discount.
5.  We display the results.

This small example demonstrates how variables, data types and operators
work together in a real program.

------------------------------------------------------------------------

## 2.18 Common errors and debugging

Understanding errors is an important programming skill.

### Error 1: Using an undefined variable

``` python
print(student_name)
```

If `student_name` has not been defined, Python raises a `NameError`.

Correction:

``` python
student_name = "Asha"
print(student_name)
```

### Error 2: Mixing incompatible types

``` python
age = 20

print("Age: " + age)
```

This raises a `TypeError` because Python does not automatically
concatenate a string and an integer using `+`.

Correction:

``` python
age = 20

print("Age: " + str(age))
```

Or use an f-string:

``` python
print(f"Age: {age}")
```

### Error 3: Dividing by zero

``` python
result = 10 / 0
```

This raises a `ZeroDivisionError`.

Correction: Check that the divisor is not zero before performing the
division.

``` python
divisor = 0

if divisor != 0:
    result = 10 / divisor
    print(result)
else:
    print("Cannot divide by zero.")
```

### Error 4: Incorrect conversion

``` python
number = int("hello")
```

This raises a `ValueError`.

Correction: Make sure the input contains a valid integer representation,
or handle the conversion error.

``` python
value = "25"

try:
    number = int(value)
    print(number)
except ValueError:
    print("Please provide a valid whole number.")
```

------------------------------------------------------------------------

## 2.19 Practical exercises

Try solving these exercises independently before checking the solutions.

### Exercise 1 --- Personal information

Create variables for:

-   Your name
-   Your age
-   Your city
-   Your learning goal

Display all four values.

### Exercise 2 --- Basic calculator

Create two number variables and calculate:

-   Addition
-   Subtraction
-   Multiplication
-   Division

Display each result.

### Exercise 3 --- Rectangle calculator

Create variables for the length and width of a rectangle.

Calculate:

-   Area = length × width
-   Perimeter = 2 × (length + width)

### Exercise 4 --- Temperature conversion

Convert a temperature from Celsius to Fahrenheit using:

``` text
Fahrenheit = (Celsius × 9/5) + 32
```

### Exercise 5 --- Even or odd

Create an integer variable and use the modulus operator to determine
whether it is even or odd.

### Exercise 6 --- Comparison practice

Create two number variables and compare them using:

-   `==`
-   `!=`
-   `>`
-   `<`
-   `>=`
-   `<=`

### Exercise 7 --- Logical conditions

Create variables for a student's marks and attendance.

Use logical operators to check whether the student satisfies both of
these conditions:

-   Marks are at least 40.
-   Attendance is at least 75.

### Exercise 8 --- Shopping bill

Create a simple bill calculator with:

-   Product name
-   Product price
-   Quantity
-   Discount

Calculate and display the final amount.

------------------------------------------------------------------------

## 2.20 Knowledge checkpoint

Make sure you can answer these questions without looking back.

1.  What is a variable?
2.  What does the assignment operator `=` do?
3.  What is the difference between an integer and a float?
4.  What is a string?
5.  What are the two Boolean values?
6.  What does `type()` return?
7.  What is type conversion?
8.  What is the difference between `/` and `//`?
9.  What does the modulus operator `%` calculate?
10. What is the difference between `=` and `==`?
11. What is the difference between `and` and `or`?
12. What is the difference between `==` and `is`?
13. What happens when a program divides a number by zero?

### Practical checkpoint

Build a small command-line calculator that:

-   Stores two numbers.
-   Performs all four basic arithmetic operations.
-   Displays the results.
-   Handles division by zero.
-   Uses descriptive variable names.

You should be able to explain each line of your program.

------------------------------------------------------------------------

## 2.21 Further reading

Use official documentation to deepen your understanding.

1.  [Python --- Built-in
    Types](https://docs.python.org/3/library/stdtypes.html)
2.  [Python --- Built-in
    Functions](https://docs.python.org/3/library/functions.html)
3.  [Python --- Expressions and
    Operators](https://docs.python.org/3/reference/expressions.html)
4.  [Python --- Data
    Model](https://docs.python.org/3/reference/datamodel.html)
5.  [PEP 8 --- Style Guide for Python
    Code](https://peps.python.org/pep-0008/)

------------------------------------------------------------------------

## Chapter summary

In this chapter, you learned how Python stores and works with
information through names and objects.

You explored variables, naming conventions, fundamental data types, type
inspection, type conversion and the main categories of operators.

These concepts are the foundation of almost every Python program. They
will be used throughout the rest of this curriculum, including machine
learning, LLM APIs, data processing, RAG systems and AI agents.

**Next chapter:** Chapter 03 --- Python Conditions and Loops.

In the next chapter, we will learn how to make programs take decisions
and repeat instructions using `if`, `elif`, `else`, `for` and `while`.
