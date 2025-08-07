import * as vscode from 'vscode';
import { QuartoParser } from './parser/quartoParser';
import { MarkdownValidator } from './validators/markdownValidator';
import { LaTeXValidator } from './validators/latexValidator';
import { RCodeValidator } from './validators/rcodeValidator';
import { JournalComplianceChecker } from './compliance/journalCompliance';

let positronApi: any;

export async function activate(context: vscode.ExtensionContext) {
  // Try to acquire Positron API
  try {
    const { tryAcquirePositronApi } = await import('@posit-dev/positron');
    positronApi = tryAcquirePositronApi();
  } catch (error) {
    console.log('Positron API not available, running in standard VS Code mode');
  }

  const parser = new QuartoParser();
  const markdownValidator = new MarkdownValidator();
  const latexValidator = new LaTeXValidator();
  const rcodeValidator = new RCodeValidator(positronApi);
  const journalChecker = new JournalComplianceChecker();

  // Register commands
  const validateCommand = vscode.commands.registerCommand('quartoedit.validateDocument', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !editor.document.fileName.endsWith('.qmd')) {
      vscode.window.showWarningMessage('Please open a Quarto (.qmd) file');
      return;
    }

    const document = parser.parse(editor.document.getText());
    const diagnostics: vscode.Diagnostic[] = [];

    // Validate each block
    for (const block of document.content) {
      switch (block.type) {
        case 'markdown':
          const markdownIssues = markdownValidator.validate(block);
          diagnostics.push(...markdownIssues.map(issue => createDiagnostic(issue, block)));
          break;
        
        case 'math':
          const mathIssues = latexValidator.validate(block);
          diagnostics.push(...mathIssues.map(issue => createDiagnostic(issue, block)));
          break;
        
        case 'code':
          if (block.language === 'r' && positronApi) {
            const codeIssues = await rcodeValidator.validate(block);
            diagnostics.push(...codeIssues.map(issue => createDiagnostic(issue, block)));
          }
          break;
      }
    }

    // Show results
    const collection = vscode.languages.createDiagnosticCollection('quartoedit');
    collection.set(editor.document.uri, diagnostics);
    
    vscode.window.showInformationMessage(`QuartoEdit: Found ${diagnostics.length} issues`);
  });

  const journalComplianceCommand = vscode.commands.registerCommand('quartoedit.checkJournalCompliance', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !editor.document.fileName.endsWith('.qmd')) {
      vscode.window.showWarningMessage('Please open a Quarto (.qmd) file');
      return;
    }

    const journalType = await vscode.window.showQuickPick(
      ['Nature', 'IEEE', 'Science'],
      { placeHolder: 'Select target journal' }
    );

    if (!journalType) return;

    const document = parser.parse(editor.document.getText());
    const issues = journalChecker.checkCompliance(document, journalType.toLowerCase() as any);
    
    if (issues.length === 0) {
      vscode.window.showInformationMessage(`Document complies with ${journalType} formatting guidelines`);
    } else {
      vscode.window.showWarningMessage(`Found ${issues.length} ${journalType} compliance issues`);
      // Could show detailed issues in problems panel
    }
  });

  const validateRCodeCommand = vscode.commands.registerCommand('quartoedit.validateRCode', async () => {
    if (!positronApi) {
      vscode.window.showErrorMessage('R code validation requires Positron IDE');
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor || !editor.document.fileName.endsWith('.qmd')) {
      vscode.window.showWarningMessage('Please open a Quarto (.qmd) file');
      return;
    }

    const document = parser.parse(editor.document.getText());
    const rBlocks = document.content.filter(block => block.type === 'code' && block.language === 'r');
    
    let totalIssues = 0;
    for (const block of rBlocks) {
      const issues = await rcodeValidator.validate(block);
      totalIssues += issues.length;
    }

    vscode.window.showInformationMessage(`R Code validation: Found ${totalIssues} issues in ${rBlocks.length} code chunks`);
  });

  context.subscriptions.push(validateCommand, journalComplianceCommand, validateRCodeCommand);

  // Register diagnostic provider for real-time validation
  const diagnosticProvider = new QuartoDiagnosticProvider(parser, markdownValidator, latexValidator, rcodeValidator);
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument(e => {
      if (e.document.fileName.endsWith('.qmd')) {
        diagnosticProvider.updateDiagnostics(e.document);
      }
    })
  );
}

class QuartoDiagnosticProvider {
  private diagnosticCollection = vscode.languages.createDiagnosticCollection('quartoedit');

  constructor(
    private parser: QuartoParser,
    private markdownValidator: MarkdownValidator,
    private latexValidator: LaTeXValidator,
    private rcodeValidator: RCodeValidator
  ) {}

  async updateDiagnostics(document: vscode.TextDocument) {
    if (!document.fileName.endsWith('.qmd')) return;

    const quartoDoc = this.parser.parse(document.getText());
    const diagnostics: vscode.Diagnostic[] = [];

    for (const block of quartoDoc.content) {
      switch (block.type) {
        case 'markdown':
          const markdownIssues = this.markdownValidator.validate(block);
          diagnostics.push(...markdownIssues.map(issue => createDiagnostic(issue, block)));
          break;
        
        case 'math':
          const mathIssues = this.latexValidator.validate(block);
          diagnostics.push(...mathIssues.map(issue => createDiagnostic(issue, block)));
          break;
      }
    }

    this.diagnosticCollection.set(document.uri, diagnostics);
  }
}

function createDiagnostic(issue: ValidationIssue, block: any): vscode.Diagnostic {
  const range = new vscode.Range(
    new vscode.Position(block.startLine + (issue.line || 0), issue.column || 0),
    new vscode.Position(block.startLine + (issue.line || 0), (issue.column || 0) + (issue.length || 1))
  );

  const severity = issue.severity === 'error' 
    ? vscode.DiagnosticSeverity.Error 
    : vscode.DiagnosticSeverity.Warning;

  return new vscode.Diagnostic(range, issue.message, severity);
}

interface ValidationIssue {
  message: string;
  severity: 'error' | 'warning';
  line?: number;
  column?: number;
  length?: number;
}

export function deactivate() {}