export interface QuartoDocument {
  yaml: YamlFrontMatter;
  content: QuartoBlock[];
}

export interface YamlFrontMatter {
  title?: string;
  author?: string | string[];
  date?: string;
  format?: any;
  bibliography?: string;
  [key: string]: any;
}

export interface QuartoBlock {
  type: 'markdown' | 'code' | 'yaml' | 'math';
  content: string;
  startLine: number;
  endLine: number;
  language?: string;
  options?: { [key: string]: any };
}

export class QuartoParser {
  parse(content: string): QuartoDocument {
    const lines = content.split('\n');
    const blocks: QuartoBlock[] = [];
    let yaml: YamlFrontMatter = {};
    
    let i = 0;
    
    // Parse YAML frontmatter
    if (lines[0]?.trim() === '---') {
      i = 1;
      const yamlLines: string[] = [];
      while (i < lines.length && lines[i].trim() !== '---') {
        yamlLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // Skip closing ---
      
      yaml = this.parseYaml(yamlLines.join('\n'));
    }
    
    // Parse content blocks
    while (i < lines.length) {
      const line = lines[i];
      
      if (line.match(/^```\{[^}]+\}/)) {
        // Code block
        const block = this.parseCodeBlock(lines, i);
        blocks.push(block);
        i = block.endLine + 1;
      } else if (line.includes('$$') || line.match(/\$[^$]+\$/)) {
        // Math block
        const block = this.parseMathBlock(lines, i);
        blocks.push(block);
        i = block.endLine + 1;
      } else {
        // Markdown block
        const block = this.parseMarkdownBlock(lines, i);
        blocks.push(block);
        i = block.endLine + 1;
      }
    }
    
    return { yaml, content: blocks };
  }
  
  private parseYaml(yamlContent: string): YamlFrontMatter {
    // Simple YAML parser - in production, use a proper YAML library
    const yaml: YamlFrontMatter = {};
    const lines = yamlContent.split('\n');
    
    for (const line of lines) {
      const match = line.match(/^(\w+):\s*(.+)$/);
      if (match) {
        const [, key, value] = match;
        yaml[key] = value.trim().replace(/^["']|["']$/g, '');
      }
    }
    
    return yaml;
  }
  
  private parseCodeBlock(lines: string[], startIndex: number): QuartoBlock {
    const startLine = lines[startIndex];
    const match = startLine.match(/^```\{([^}]+)\}(.*)$/);
    const language = match?.[1] || '';
    const options = this.parseCodeOptions(match?.[2] || '');
    
    let endIndex = startIndex + 1;
    const contentLines: string[] = [];
    
    while (endIndex < lines.length && !lines[endIndex].startsWith('```')) {
      contentLines.push(lines[endIndex]);
      endIndex++;
    }
    
    return {
      type: 'code',
      content: contentLines.join('\n'),
      startLine: startIndex,
      endLine: endIndex,
      language,
      options
    };
  }
  
  private parseCodeOptions(optionsStr: string): { [key: string]: any } {
    const options: { [key: string]: any } = {};
    const matches = optionsStr.matchAll(/(\w+)=([^,\s]+)/g);
    
    for (const match of matches) {
      options[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
    
    return options;
  }
  
  private parseMathBlock(lines: string[], startIndex: number): QuartoBlock {
    const line = lines[startIndex];
    
    if (line.includes('$$')) {
      // Block math
      let endIndex = startIndex;
      let content = '';
      
      if (line.match(/\$\$.*\$\$/)) {
        // Single line block math
        content = line;
      } else {
        // Multi-line block math
        content = line;
        endIndex++;
        while (endIndex < lines.length && !lines[endIndex].includes('$$')) {
          content += '\n' + lines[endIndex];
          endIndex++;
        }
        if (endIndex < lines.length) {
          content += '\n' + lines[endIndex];
        }
      }
      
      return {
        type: 'math',
        content,
        startLine: startIndex,
        endLine: endIndex
      };
    } else {
      // Inline math - treat as markdown for now
      return {
        type: 'markdown',
        content: line,
        startLine: startIndex,
        endLine: startIndex
      };
    }
  }
  
  private parseMarkdownBlock(lines: string[], startIndex: number): QuartoBlock {
    let endIndex = startIndex;
    const contentLines: string[] = [];
    
    // Collect consecutive non-code, non-math lines
    while (endIndex < lines.length && 
           !lines[endIndex].match(/^```\{[^}]+\}/) && 
           !lines[endIndex].includes('$$')) {
      contentLines.push(lines[endIndex]);
      endIndex++;
      
      // Stop at empty line followed by special block
      if (endIndex < lines.length - 1 && 
          lines[endIndex].trim() === '' && 
          (lines[endIndex + 1].match(/^```\{[^}]+\}/) || lines[endIndex + 1].includes('$$'))) {
        break;
      }
    }
    
    return {
      type: 'markdown',
      content: contentLines.join('\n'),
      startLine: startIndex,
      endLine: endIndex - 1
    };
  }
}