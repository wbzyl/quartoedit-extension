import { QuartoBlock } from '../parser/quartoParser';
import { ValidationIssue } from './markdownValidator';

export class LaTeXValidator {
  validate(block: QuartoBlock): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const content = block.content;
    
    // Check for balanced delimiters
    issues.push(...this.checkBalancedDelimiters(content));
    
    // Check for common LaTeX syntax errors
    issues.push(...this.checkSyntaxErrors(content));
    
    // Check for scientific notation best practices
    issues.push(...this.checkScientificNotation(content));
    
    // Check for proper equation formatting
    issues.push(...this.checkEquationFormatting(content));
    
    return issues;
  }
  
  private checkBalancedDelimiters(content: string): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check balanced braces
      const braceStack: number[] = [];
      for (let j = 0; j < line.length; j++) {
        if (line[j] === '{') {
          braceStack.push(j);
        } else if (line[j] === '}') {
          if (braceStack.length === 0) {
            issues.push({
              message: 'Unmatched closing brace',
              severity: 'error',
              line: i,
              column: j,
              length: 1
            });
          } else {
            braceStack.pop();
          }
        }
      }
      
      // Report unmatched opening braces
      for (const pos of braceStack) {
        issues.push({
          message: 'Unmatched opening brace',
          severity: 'error',
          line: i,
          column: pos,
          length: 1
        });
      }
      
      // Check balanced dollar signs for inline math
      const dollarCount = (line.match(/(?<!\\)\$/g) || []).length;
      if (dollarCount % 2 !== 0) {
        issues.push({
          message: 'Unmatched dollar sign for inline math',
          severity: 'error',
          line: i,
          column: line.indexOf('$'),
          length: 1
        });
      }
      
      // Check balanced parentheses in math mode
      const parenStack: number[] = [];
      for (let j = 0; j < line.length; j++) {
        if (line[j] === '(' && this.isInMathMode(line, j)) {
          parenStack.push(j);
        } else if (line[j] === ')' && this.isInMathMode(line, j)) {
          if (parenStack.length === 0) {
            issues.push({
              message: 'Unmatched closing parenthesis in math mode',
              severity: 'error',
              line: i,
              column: j,
              length: 1
            });
          } else {
            parenStack.pop();
          }
        }
      }
    }
    
    return issues;
  }
  
  private checkSyntaxErrors(content: string): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for common LaTeX command errors
      const invalidCommands = [
        { pattern: /\\begin\{([^}]+)\}/, message: 'Verify environment name is correct' },
        { pattern: /\\end\{([^}]+)\}/, message: 'Verify environment name matches \\begin{}' },
        { pattern: /\\frac\{[^}]*\}\{[^}]*\}/, message: 'Check fraction syntax' },
        { pattern: /\\sqrt\[[^\]]*\]\{[^}]*\}/, message: 'Check square root syntax' },
        { pattern: /\\sum_\{[^}]*\}\^\{[^}]*\}/, message: 'Check summation syntax' },
        { pattern: /\\int_\{[^}]*\}\^\{[^}]*\}/, message: 'Check integral syntax' }
      ];
      
      for (const cmd of invalidCommands) {
        const matches = line.matchAll(new RegExp(cmd.pattern.source, 'g'));
        for (const match of matches) {
          // Basic syntax validation - would need more sophisticated parsing for full validation
          if (match[0].includes('{}')) {
            issues.push({
              message: `Empty braces in LaTeX command: ${cmd.message}`,
              severity: 'warning',
              line: i,
              column: match.index,
              length: match[0].length
            });
          }
        }
      }
      
      // Check for escaped characters that shouldn't be escaped in math mode
      const unnecessaryEscapes = /\\([#&%])/g;
      const escapeMatches = line.matchAll(unnecessaryEscapes);
      for (const match of escapeMatches) {
        if (this.isInMathMode(line, match.index!)) {
          issues.push({
            message: `Unnecessary escape in math mode: \\${match[1]}`,
            severity: 'warning',
            line: i,
            column: match.index,
            length: match[0].length
          });
        }
      }
      
      // Check for missing backslashes before common functions
      const functions = ['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'min', 'max', 'lim', 'det'];
      for (const func of functions) {
        const pattern = new RegExp(`(?<!\\\\)\\b${func}\\b`, 'g');
        const funcMatches = line.matchAll(pattern);
        for (const match of funcMatches) {
          if (this.isInMathMode(line, match.index!)) {
            issues.push({
              message: `Use \\${func} instead of ${func} in math mode`,
              severity: 'warning',
              line: i,
              column: match.index,
              length: match[0].length
            });
          }
        }
      }
    }
    
    return issues;
  }
  
  private checkScientificNotation(content: string): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for proper scientific notation (e.g., 1.23 × 10³ vs 1.23e3)
      const scientificPattern = /\d+\.?\d*[eE][+-]?\d+/g;
      const matches = line.matchAll(scientificPattern);
      
      for (const match of matches) {
        if (this.isInMathMode(line, match.index!)) {
          issues.push({
            message: 'Use LaTeX notation for scientific numbers: $1.23 \\times 10^{3}$',
            severity: 'warning',
            line: i,
            column: match.index,
            length: match[0].length
          });
        }
      }
      
      // Check for units formatting
      const unitPattern = /\d+\s*([A-Za-z]+)/g;
      const unitMatches = line.matchAll(unitPattern);
      
      for (const match of unitMatches) {
        const unit = match[1];
        const commonUnits = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd', 'Hz', 'N', 'Pa', 'J', 'W', 'C', 'V', 'F', 'Ω', 'S', 'Wb', 'T', 'H', 'lm', 'lx'];
        
        if (commonUnits.includes(unit) && this.isInMathMode(line, match.index!)) {
          issues.push({
            message: `Use \\text{${unit}} or \\mathrm{${unit}} for units in math mode`,
            severity: 'warning',
            line: i,
            column: match.index,
            length: match[0].length
          });
        }
      }
    }
    
    return issues;
  }
  
  private checkEquationFormatting(content: string): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for equation numbering consistency
      if (line.includes('\\begin{equation}')) {
        if (!line.includes('\\label{eq:')) {
          issues.push({
            message: 'Consider adding a label to numbered equations: \\label{eq:name}',
            severity: 'warning',
            line: i,
            column: 0,
            length: line.length
          });
        }
      }
      
      // Check for alignment in multi-line equations
      if (line.includes('\\begin{align}') || line.includes('\\begin{eqnarray}')) {
        const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
        if (nextLine && !nextLine.includes('&')) {
          issues.push({
            message: 'Use & for alignment in multi-line equations',
            severity: 'warning',
            line: i + 1,
            column: 0,
            length: nextLine.length
          });
        }
      }
      
      // Check for proper spacing around operators
      const operatorPattern = /([^\\])(=|\+|-|\*|<|>|≤|≥|≈|≡)([^\\])/g;
      const operatorMatches = line.matchAll(operatorPattern);
      
      for (const match of operatorMatches) {
        if (this.isInMathMode(line, match.index!)) {
          const beforeChar = match[1];
          const afterChar = match[3];
          
          if (beforeChar !== ' ' && afterChar !== ' ') {
            issues.push({
              message: 'Add spaces around operators in equations for better readability',
              severity: 'warning',
              line: i,
              column: match.index! + 1,
              length: match[2].length
            });
          }
        }
      }
    }
    
    return issues;
  }
  
  private isInMathMode(line: string, position: number): boolean {
    // Simple check for math mode - count dollar signs before position
    const beforeText = line.substring(0, position);
    const dollarCount = (beforeText.match(/(?<!\\)\$/g) || []).length;
    
    // Also check for display math mode
    const inDisplayMath = beforeText.includes('$$') || beforeText.includes('\\begin{equation}') || 
                         beforeText.includes('\\begin{align}') || beforeText.includes('\\[');
    
    return (dollarCount % 2 === 1) || inDisplayMath;
  }
}