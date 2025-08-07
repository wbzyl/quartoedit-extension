import { QuartoBlock } from '../parser/quartoParser';

export interface ValidationIssue {
  message: string;
  severity: 'error' | 'warning';
  line?: number;
  column?: number;
  length?: number;
}

export class MarkdownValidator {
  validate(block: QuartoBlock): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const lines = block.content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for scientific writing issues
      issues.push(...this.checkScientificWriting(line, i));
      
      // Check citations
      issues.push(...this.checkCitations(line, i));
      
      // Check figure/table references
      issues.push(...this.checkCrossReferences(line, i));
      
      // Check heading structure
      issues.push(...this.checkHeadings(line, i));
      
      // Check abbreviations
      issues.push(...this.checkAbbreviations(line, i));
    }
    
    return issues;
  }
  
  private checkScientificWriting(line: string, lineIndex: number): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    
    // Check for passive voice (simplified detection)
    const passivePatterns = [
      /\bis\s+\w+ed\b/gi,
      /\bare\s+\w+ed\b/gi,
      /\bwas\s+\w+ed\b/gi,
      /\bwere\s+\w+ed\b/gi
    ];
    
    for (const pattern of passivePatterns) {
      const matches = line.matchAll(pattern);
      for (const match of matches) {
        issues.push({
          message: 'Consider using active voice for clearer scientific writing',
          severity: 'warning',
          line: lineIndex,
          column: match.index,
          length: match[0].length
        });
      }
    }
    
    // Check for first person usage (discouraged in many scientific journals)
    const firstPersonPattern = /\b(I|we|our|us|my)\b/gi;
    const matches = line.matchAll(firstPersonPattern);
    for (const match of matches) {
      issues.push({
        message: 'Avoid first person in formal scientific writing',
        severity: 'warning',
        line: lineIndex,
        column: match.index,
        length: match[0].length
      });
    }
    
    // Check for informal contractions
    const contractionPattern = /\b(don't|won't|can't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't)\b/gi;
    const contractionMatches = line.matchAll(contractionPattern);
    for (const match of contractionMatches) {
      issues.push({
        message: 'Avoid contractions in formal scientific writing',
        severity: 'warning',
        line: lineIndex,
        column: match.index,
        length: match[0].length
      });
    }
    
    return issues;
  }
  
  private checkCitations(line: string, lineIndex: number): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    
    // Check for citation format [@author2023]
    const citationPattern = /@\w+\d{4}/g;
    const citations = line.matchAll(citationPattern);
    
    for (const citation of citations) {
      // Check if citation is properly bracketed
      const beforeChar = line[citation.index! - 1];
      const afterChar = line[citation.index! + citation[0].length];
      
      if (beforeChar !== '[' || afterChar !== ']') {
        issues.push({
          message: 'Citations should be enclosed in brackets [@author2023]',
          severity: 'error',
          line: lineIndex,
          column: citation.index,
          length: citation[0].length
        });
      }
    }
    
    // Check for multiple citations format
    const multipleCitationPattern = /\[@\w+\d{4};\s*@\w+\d{4}\]/g;
    const multipleCitations = line.matchAll(multipleCitationPattern);
    
    for (const citation of multipleCitations) {
      // Ensure proper spacing after semicolon
      if (!citation[0].includes('; @')) {
        issues.push({
          message: 'Use space after semicolon in multiple citations [@author2023; @author2024]',
          severity: 'warning',
          line: lineIndex,
          column: citation.index,
          length: citation[0].length
        });
      }
    }
    
    return issues;
  }
  
  private checkCrossReferences(line: string, lineIndex: number): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    
    // Check figure references
    const figRefPattern = /Figure\s+\d+/gi;
    const figMatches = line.matchAll(figRefPattern);
    
    for (const match of figMatches) {
      if (!match[0].startsWith('Figure')) {
        issues.push({
          message: 'Figure references should be capitalized: "Figure 1"',
          severity: 'warning',
          line: lineIndex,
          column: match.index,
          length: match[0].length
        });
      }
    }
    
    // Check table references
    const tableRefPattern = /Table\s+\d+/gi;
    const tableMatches = line.matchAll(tableRefPattern);
    
    for (const match of tableMatches) {
      if (!match[0].startsWith('Table')) {
        issues.push({
          message: 'Table references should be capitalized: "Table 1"',
          severity: 'warning',
          line: lineIndex,
          column: match.index,
          length: match[0].length
        });
      }
    }
    
    // Check equation references
    const eqRefPattern = /Equation\s+\d+/gi;
    const eqMatches = line.matchAll(eqRefPattern);
    
    for (const match of eqMatches) {
      if (!match[0].startsWith('Equation')) {
        issues.push({
          message: 'Equation references should be capitalized: "Equation 1"',
          severity: 'warning',
          line: lineIndex,
          column: match.index,
          length: match[0].length
        });
      }
    }
    
    return issues;
  }
  
  private checkHeadings(line: string, lineIndex: number): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    
    // Check heading format
    const headingPattern = /^#+\s+(.+)$/;
    const match = line.match(headingPattern);
    
    if (match) {
      const headingText = match[1];
      
      // Check for proper capitalization (Title Case for main headings)
      const level = line.indexOf(' ');
      if (level <= 2) { // Main headings (# and ##)
        const words = headingText.split(' ');
        const shouldBeCapitalized = words.filter((word, i) => {
          // Skip articles, prepositions, conjunctions unless first word
          const skipWords = ['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'if', 'in', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet'];
          return i === 0 || !skipWords.includes(word.toLowerCase());
        });
        
        for (const word of shouldBeCapitalized) {
          if (word[0] !== word[0].toUpperCase()) {
            issues.push({
              message: 'Main headings should use title case capitalization',
              severity: 'warning',
              line: lineIndex,
              column: line.indexOf(word),
              length: word.length
            });
            break; // Only report once per heading
          }
        }
      }
    }
    
    return issues;
  }
  
  private checkAbbreviations(line: string, lineIndex: number): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    
    // Check for common scientific abbreviations that should be defined
    const abbreviations = ['DNA', 'RNA', 'PCR', 'CRISPR', 'MRI', 'CT', 'NMR', 'UV', 'IR', 'MS'];
    
    for (const abbr of abbreviations) {
      const pattern = new RegExp(`\\b${abbr}\\b`, 'g');
      const matches = line.matchAll(pattern);
      
      for (const match of matches) {
        // This is a simple check - in practice, you'd track whether abbreviations were defined earlier
        issues.push({
          message: `Consider defining abbreviation "${abbr}" on first use`,
          severity: 'warning',
          line: lineIndex,
          column: match.index,
          length: match[0].length
        });
      }
    }
    
    return issues;
  }
}