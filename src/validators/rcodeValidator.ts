import { QuartoBlock } from '../parser/quartoParser';
import { ValidationIssue } from './markdownValidator';

export class RCodeValidator {
  constructor(private positronApi?: any) {}
  
  async validate(block: QuartoBlock): Promise<ValidationIssue[]> {
    const issues: ValidationIssue[] = [];
    
    // Static analysis
    issues.push(...this.checkSyntaxIssues(block));
    issues.push(...this.checkStyleIssues(block));
    issues.push(...this.checkStatisticalPractices(block));
    issues.push(...this.checkReproducibility(block));
    
    // Dynamic analysis using Positron API
    if (this.positronApi) {
      try {
        const dynamicIssues = await this.checkWithPositron(block);
        issues.push(...dynamicIssues);
      } catch (error) {
        console.warn('Failed to run dynamic R code analysis:', error);
      }
    }
    
    return issues;
  }
  
  private checkSyntaxIssues(block: QuartoBlock): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = block.content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('#')) continue;
      
      // Check for unmatched parentheses
      const parenCount = (line.match(/\(/g) || []).length - (line.match(/\)/g) || []).length;
      if (parenCount !== 0) {
        issues.push({
          message: 'Unmatched parentheses',
          severity: 'error',
          line: i,
          column: 0,
          length: line.length
        });
      }
      
      // Check for unmatched brackets
      const bracketCount = (line.match(/\[/g) || []).length - (line.match(/\]/g) || []).length;
      if (bracketCount !== 0) {
        issues.push({
          message: 'Unmatched brackets',
          severity: 'error',
          line: i,
          column: 0,
          length: line.length
        });
      }
      
      // Check for unmatched braces
      const braceCount = (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      if (braceCount !== 0) {
        issues.push({
          message: 'Unmatched braces',
          severity: 'error',
          line: i,
          column: 0,
          length: line.length
        });
      }
      
      // Check for assignment operator recommendations
      if (line.includes('=') && !line.includes('==') && !line.includes('!=') && !line.includes('<=') && !line.includes('>=')) {
        const assignmentMatch = line.match(/(\w+)\s*=\s*/);
        if (assignmentMatch && !line.includes('function(')) {
          issues.push({
            message: 'Consider using <- for assignment instead of =',
            severity: 'warning',
            line: i,
            column: line.indexOf('='),
            length: 1
          });
        }
      }
    }
    
    return issues;
  }
  
  private checkStyleIssues(block: QuartoBlock): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = block.content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check line length (recommended max 80 characters)
      if (line.length > 80) {
        issues.push({
          message: 'Line exceeds 80 characters (R style guide recommendation)',
          severity: 'warning',
          line: i,
          column: 80,
          length: line.length - 80
        });
      }
      
      // Check for proper spacing around operators
      const operatorPattern = /(\w)([+\-*/=<>!&|])(\w)/g;
      const matches = line.matchAll(operatorPattern);
      for (const match of matches) {
        if (!match[0].includes(' ')) {
          issues.push({
            message: 'Add spaces around operators for better readability',
            severity: 'warning',
            line: i,
            column: match.index! + 1,
            length: 1
          });
        }
      }
      
      // Check for proper function naming (should be snake_case or camelCase)
      const functionPattern = /(\w+)\s*<-\s*function/g;
      const funcMatches = line.matchAll(functionPattern);
      for (const match of funcMatches) {
        const funcName = match[1];
        const isSnakeCase = /^[a-z][a-z0-9_]*$/.test(funcName);
        const isCamelCase = /^[a-z][a-zA-Z0-9]*$/.test(funcName);
        
        if (!isSnakeCase && !isCamelCase) {
          issues.push({
            message: 'Function names should use snake_case or camelCase',
            severity: 'warning',
            line: i,
            column: match.index!,
            length: funcName.length
          });
        }
      }
      
      // Check for variable naming conventions
      const varPattern = /(\w+)\s*<-/g;
      const varMatches = line.matchAll(varPattern);
      for (const match of varMatches) {
        const varName = match[1];
        if (/[A-Z]/.test(varName[0])) {
          issues.push({
            message: 'Variable names should start with lowercase letter',
            severity: 'warning',
            line: i,
            column: match.index!,
            length: varName.length
          });
        }
      }
    }
    
    return issues;
  }
  
  private checkStatisticalPractices(block: QuartoBlock): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const content = block.content;
    
    // Check for common statistical issues
    const statisticalChecks = [
      {
        pattern: /p\.value\s*<\s*0\.05/gi,
        message: 'Consider reporting exact p-values instead of thresholds'
      },
      {
        pattern: /cor\.test.*method\s*=\s*["']pearson["']/gi,
        message: 'Verify assumptions for Pearson correlation (normality, linearity)'
      },
      {
        pattern: /t\.test.*var\.equal\s*=\s*TRUE/gi,
        message: 'Consider using Welch t-test (var.equal=FALSE) as default'
      },
      {
        pattern: /lm\(/gi,
        message: 'Remember to check model assumptions (residuals, normality, etc.)'
      },
      {
        pattern: /mean\([^,)]+\)/gi,
        message: 'Consider handling NA values explicitly with na.rm parameter'
      }
    ];
    
    for (const check of statisticalChecks) {
      const matches = content.matchAll(check.pattern);
      for (const match of matches) {
        const lineIndex = content.substring(0, match.index!).split('\n').length - 1;
        issues.push({
          message: check.message,
          severity: 'warning',
          line: lineIndex,
          column: match.index! - content.lastIndexOf('\n', match.index!) - 1,
          length: match[0].length
        });
      }
    }
    
    // Check for missing error handling
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for file operations without error handling
      if (line.includes('read.csv') || line.includes('read.table') || line.includes('readLines')) {
        const nextLines = lines.slice(i + 1, i + 3).join(' ');
        if (!nextLines.includes('try(') && !nextLines.includes('tryCatch(')) {
          issues.push({
            message: 'Consider adding error handling for file operations',
            severity: 'warning',
            line: i,
            column: 0,
            length: line.length
          });
        }
      }
    }
    
    return issues;
  }
  
  private checkReproducibility(block: QuartoBlock): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const content = block.content;
    
    // Check for random seed setting
    if (content.includes('sample(') || content.includes('runif(') || content.includes('rnorm(')) {
      if (!content.includes('set.seed(')) {
        issues.push({
          message: 'Consider setting random seed for reproducibility: set.seed(123)',
          severity: 'warning',
          line: 0,
          column: 0,
          length: 1
        });
      }
    }
    
    // Check for package loading best practices
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (line.includes('library(') || line.includes('require(')) {
        // Suggest using library() over require()
        if (line.includes('require(')) {
          issues.push({
            message: 'Use library() instead of require() for package loading',
            severity: 'warning',
            line: i,
            column: line.indexOf('require'),
            length: 7
          });
        }
        
        // Check if package is loaded conditionally
        if (!line.includes('if(') && i > 0) {
          issues.push({
            message: 'Consider loading packages at the beginning of the document',
            severity: 'warning',
            line: i,
            column: 0,
            length: line.length
          });
        }
      }
      
      // Check for hardcoded paths
      if (line.includes('"/') || line.includes('"C:') || line.includes('"/Users/') || line.includes('"/home/')) {
        issues.push({
          message: 'Avoid hardcoded file paths for reproducibility. Use here::here() or relative paths',
          severity: 'warning',
          line: i,
          column: line.indexOf('"'),
          length: line.length - line.indexOf('"')
        });
      }
    }
    
    return issues;
  }
  
  private async checkWithPositron(block: QuartoBlock): Promise<ValidationIssue[]> {
    if (!this.positronApi?.runtime) {
      return [];
    }
    
    const issues: ValidationIssue[] = [];
    
    try {
      // Check if R runtime is available
      const runtimeInfo = await this.positronApi.runtime.getRuntimeInfo();
      if (runtimeInfo.language !== 'r') {
        return issues;
      }
      
      // Create a syntax check command
      const syntaxCheckCode = `
        tryCatch({
          parse(text = ${JSON.stringify(block.content)})
          "SYNTAX_OK"
        }, error = function(e) {
          paste("SYNTAX_ERROR:", e$message)
        })
      `;
      
      // Execute syntax check
      const result = await this.positronApi.runtime.executeCode(syntaxCheckCode);
      
      if (result && result.includes('SYNTAX_ERROR:')) {
        issues.push({
          message: result.replace('SYNTAX_ERROR:', 'Syntax error: '),
          severity: 'error',
          line: 0,
          column: 0,
          length: 1
        });
      }
      
      // Check for undefined variables (simplified)
      const varCheckCode = `
        code_text <- ${JSON.stringify(block.content)}
        # Extract variable assignments
        assignments <- stringr::str_extract_all(code_text, "\\\\b\\\\w+\\\\s*<-")[[1]]
        assigned_vars <- stringr::str_remove_all(assignments, "\\\\s*<-")
        
        # Extract variable usage
        usage <- stringr::str_extract_all(code_text, "\\\\b\\\\w+")[[1]]
        
        # Find potentially undefined variables
        undefined <- setdiff(usage, c(assigned_vars, ls(.GlobalEnv), "c", "data.frame", "list", "mean", "sum", "length"))
        if(length(undefined) > 0) {
          paste("UNDEFINED_VARS:", paste(undefined, collapse=","))
        } else {
          "NO_UNDEFINED_VARS"
        }
      `;
      
      const varResult = await this.positronApi.runtime.executeCode(varCheckCode);
      
      if (varResult && varResult.includes('UNDEFINED_VARS:')) {
        const undefinedVars = varResult.replace('UNDEFINED_VARS:', '').split(',');
        for (const variable of undefinedVars) {
          if (variable.trim()) {
            issues.push({
              message: `Potentially undefined variable: ${variable.trim()}`,
              severity: 'warning',
              line: 0,
              column: 0,
              length: 1
            });
          }
        }
      }
      
    } catch (error) {
      console.warn('Error in Positron R code validation:', error);
    }
    
    return issues;
  }
}