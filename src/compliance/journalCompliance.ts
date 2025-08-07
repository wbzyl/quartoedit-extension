import { QuartoDocument } from '../parser/quartoParser';

export interface ComplianceIssue {
  rule: string;
  message: string;
  severity: 'error' | 'warning';
  section?: string;
}

export type JournalType = 'nature' | 'ieee' | 'science';

export class JournalComplianceChecker {
  checkCompliance(document: QuartoDocument, journal: JournalType): ComplianceIssue[] {
    switch (journal) {
      case 'nature':
        return this.checkNatureCompliance(document);
      case 'ieee':
        return this.checkIEEECompliance(document);
      case 'science':
        return this.checkScienceCompliance(document);
      default:
        return [];
    }
  }
  
  private checkNatureCompliance(document: QuartoDocument): ComplianceIssue[] {
    const issues: ComplianceIssue[] = [];
    
    // Check title requirements
    if (document.yaml.title) {
      if (document.yaml.title.length > 90) {
        issues.push({
          rule: 'title-length',
          message: 'Title exceeds Nature\'s 90 character limit',
          severity: 'error',
          section: 'title'
        });
      }
      
      if (!/^[A-Z]/.test(document.yaml.title)) {
        issues.push({
          rule: 'title-capitalization',
          message: 'Title should start with capital letter',
          severity: 'warning',
          section: 'title'
        });
      }
    }
    
    // Check abstract requirements
    const abstractBlock = this.findSection(document, /abstract|summary/i);
    if (abstractBlock) {
      const wordCount = this.countWords(abstractBlock.content);
      if (wordCount > 200) {
        issues.push({
          rule: 'abstract-length',
          message: `Abstract exceeds Nature's 200 word limit (${wordCount} words)`,
          severity: 'error',
          section: 'abstract'
        });
      }
      
      if (wordCount < 100) {
        issues.push({
          rule: 'abstract-length',
          message: 'Abstract may be too short for Nature (recommended 100-200 words)',
          severity: 'warning',
          section: 'abstract'
        });
      }
    } else {
      issues.push({
        rule: 'abstract-required',
        message: 'Abstract section is required for Nature submissions',
        severity: 'error',
        section: 'structure'
      });
    }
    
    // Check reference format
    this.checkNatureReferences(document, issues);
    
    // Check figure and table requirements
    this.checkNatureFigures(document, issues);
    
    // Check section structure
    this.checkNatureStructure(document, issues);
    
    return issues;
  }
  
  private checkIEEECompliance(document: QuartoDocument): ComplianceIssue[] {
    const issues: ComplianceIssue[] = [];
    
    // Check title requirements
    if (document.yaml.title) {
      if (document.yaml.title.length > 100) {
        issues.push({
          rule: 'title-length',
          message: 'Title may be too long for IEEE format',
          severity: 'warning',
          section: 'title'
        });
      }
    }
    
    // Check abstract requirements
    const abstractBlock = this.findSection(document, /abstract/i);
    if (abstractBlock) {
      const wordCount = this.countWords(abstractBlock.content);
      if (wordCount > 250) {
        issues.push({
          rule: 'abstract-length',
          message: `Abstract exceeds IEEE's recommended 250 word limit (${wordCount} words)`,
          severity: 'warning',
          section: 'abstract'
        });
      }
      
      // Check for required abstract elements
      const abstractText = abstractBlock.content.toLowerCase();
      const requiredElements = ['purpose', 'method', 'result', 'conclusion'];
      const missingElements = requiredElements.filter(element => 
        !abstractText.includes(element) && 
        !abstractText.includes(element.slice(0, -1)) // Check singular form
      );
      
      if (missingElements.length > 0) {
        issues.push({
          rule: 'abstract-structure',
          message: `Abstract should include: ${missingElements.join(', ')}`,
          severity: 'warning',
          section: 'abstract'
        });
      }
    }
    
    // Check keywords
    if (!document.yaml.keywords && !this.findSection(document, /keywords/i)) {
      issues.push({
        rule: 'keywords-required',
        message: 'Keywords section is required for IEEE submissions',
        severity: 'warning',
        section: 'metadata'
      });
    }
    
    // Check IEEE-specific reference format
    this.checkIEEEReferences(document, issues);
    
    // Check equation numbering
    this.checkIEEEEquations(document, issues);
    
    return issues;
  }
  
  private checkScienceCompliance(document: QuartoDocument): ComplianceIssue[] {
    const issues: ComplianceIssue[] = [];
    
    // Check title requirements
    if (document.yaml.title) {
      if (document.yaml.title.length > 100) {
        issues.push({
          rule: 'title-length',
          message: 'Title may be too long for Science format (recommended <100 characters)',
          severity: 'warning',
          section: 'title'
        });
      }
    }
    
    // Check abstract requirements (Science calls it "Abstract")
    const abstractBlock = this.findSection(document, /abstract/i);
    if (abstractBlock) {
      const wordCount = this.countWords(abstractBlock.content);
      if (wordCount > 125) {
        issues.push({
          rule: 'abstract-length',
          message: `Abstract exceeds Science's 125 word limit (${wordCount} words)`,
          severity: 'error',
          section: 'abstract'
        });
      }
      
      // Science abstracts should be single paragraph
      const paragraphs = abstractBlock.content.split('\n\n').filter((p: string) => p.trim().length > 0);
      if (paragraphs.length > 1) {
        issues.push({
          rule: 'abstract-structure',
          message: 'Science abstracts should be a single paragraph',
          severity: 'warning',
          section: 'abstract'
        });
      }
    }
    
    // Check main text length for research articles
    const mainTextLength = this.calculateMainTextLength(document);
    if (mainTextLength > 4500) {
      issues.push({
        rule: 'main-text-length',
        message: `Main text exceeds Science's 4500 word limit (${mainTextLength} words)`,
        severity: 'error',
        section: 'content'
      });
    }
    
    // Check reference limits
    const referenceCount = this.countReferences(document);
    if (referenceCount > 40) {
      issues.push({
        rule: 'reference-count',
        message: `Too many references for Science format (${referenceCount}/40 max)`,
        severity: 'warning',
        section: 'references'
      });
    }
    
    // Check Science-specific formatting
    this.checkScienceFormatting(document, issues);
    
    return issues;
  }
  
  private findSection(document: QuartoDocument, pattern: RegExp): any {
    for (const block of document.content) {
      if (block.type === 'markdown') {
        const lines = block.content.split('\n');
        for (const line of lines) {
          if (line.startsWith('#') && pattern.test(line)) {
            return block;
          }
        }
      }
    }
    return null;
  }
  
  private countWords(text: string): number {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  }
  
  private checkNatureReferences(document: QuartoDocument, issues: ComplianceIssue[]) {
    const content = document.content.map(block => block.content).join('\n');
    
    // Check for Nature reference format (numbered)
    const unnumberedRefs = content.match(/@\w+\d{4}/g);
    if (unnumberedRefs && unnumberedRefs.length > 0) {
      issues.push({
        rule: 'reference-format',
        message: 'Nature uses numbered references, not author-date format',
        severity: 'warning',
        section: 'references'
      });
    }
    
    // Check reference limits (Nature allows up to ~50 for Articles)
    const refCount = this.countReferences(document);
    if (refCount > 50) {
      issues.push({
        rule: 'reference-count',
        message: `High reference count (${refCount}). Nature Articles typically use <50 references`,
        severity: 'warning',
        section: 'references'
      });
    }
  }
  
  private checkNatureFigures(document: QuartoDocument, issues: ComplianceIssue[]) {
    const content = document.content.map(block => block.content).join('\n');
    
    // Count figure references
    const figureRefs = content.match(/Figure\s+\d+/gi);
    const figureCount = figureRefs ? figureRefs.length : 0;
    
    if (figureCount > 8) {
      issues.push({
        rule: 'figure-count',
        message: `High figure count (${figureCount}). Nature Articles typically use ≤8 figures`,
        severity: 'warning',
        section: 'figures'
      });
    }
    
    // Check figure citation format
    const malformedFigRefs = content.match(/figure\s+\d+/gi);
    if (malformedFigRefs && malformedFigRefs.length > 0) {
      issues.push({
        rule: 'figure-citation-format',
        message: 'Figure references should be capitalized: "Figure 1"',
        severity: 'warning',
        section: 'figures'
      });
    }
  }
  
  private checkNatureStructure(document: QuartoDocument, issues: ComplianceIssue[]) {
    const content = document.content.map(block => block.content).join('\n');
    const headings = content.match(/^#+\s+(.+)$/gm) || [];
    
    // Check for required sections
    const requiredSections = ['introduction', 'results', 'discussion', 'methods'];
    const presentSections = headings.map((h: string) => h.toLowerCase());
    
    for (const required of requiredSections) {
      const found = presentSections.some(section => section.includes(required));
      if (!found) {
        issues.push({
          rule: 'required-sections',
          message: `Missing required section: ${required}`,
          severity: 'warning',
          section: 'structure'
        });
      }
    }
  }
  
  private checkIEEEReferences(document: QuartoDocument, issues: ComplianceIssue[]) {
    const content = document.content.map(block => block.content).join('\n');
    
    // IEEE uses numbered references [1], [2], etc.
    const bracketRefs = content.match(/\[\d+\]/g);
    const atRefs = content.match(/@\w+\d{4}/g);
    
    if (atRefs && atRefs.length > 0 && (!bracketRefs || bracketRefs.length === 0)) {
      issues.push({
        rule: 'reference-format',
        message: 'IEEE uses numbered references [1], [2], not author-date format',
        severity: 'warning',
        section: 'references'
      });
    }
  }
  
  private checkIEEEEquations(document: QuartoDocument, issues: ComplianceIssue[]) {
    for (const block of document.content) {
      if (block.type === 'math') {
        // Check for equation numbering
        if (block.content.includes('\\begin{equation}') && !block.content.includes('\\label{')) {
          issues.push({
            rule: 'equation-numbering',
            message: 'Number important equations and add labels for IEEE format',
            severity: 'warning',
            section: 'equations'
          });
        }
      }
    }
  }
  
  private checkScienceFormatting(document: QuartoDocument, issues: ComplianceIssue[]) {
    const content = document.content.map(block => block.content).join('\n');
    
    // Science prefers specific terminology
    const preferredTerms = {
      'data': 'Use "data" (plural). If referring to a single measurement, use "datum"',
      'significant': 'Use "statistically significant" or specify the type of significance',
      'prove': 'Use "demonstrate", "show", or "indicate" instead of "prove" in scientific context'
    };
    
    for (const [term, suggestion] of Object.entries(preferredTerms)) {
      const pattern = new RegExp(`\\b${term}\\b`, 'gi');
      if (pattern.test(content)) {
        issues.push({
          rule: 'terminology',
          message: suggestion,
          severity: 'warning',
          section: 'language'
        });
      }
    }
  }
  
  private calculateMainTextLength(document: QuartoDocument): number {
    let wordCount = 0;
    
    for (const block of document.content) {
      if (block.type === 'markdown') {
        const content = block.content.toLowerCase();
        // Exclude abstract, references, methods, etc. from main text count
        if (!content.includes('abstract') && 
            !content.includes('references') && 
            !content.includes('methods') &&
            !content.includes('acknowledgments')) {
          wordCount += this.countWords(block.content);
        }
      }
    }
    
    return wordCount;
  }
  
  private countReferences(document: QuartoDocument): number {
    const content = document.content.map(block => block.content).join('\n');
    const bracketRefs = content.match(/\[\d+\]/g) || [];
    const atRefs = content.match(/@\w+\d{4}/g) || [];
    
    return Math.max(bracketRefs.length, atRefs.length);
  }
}