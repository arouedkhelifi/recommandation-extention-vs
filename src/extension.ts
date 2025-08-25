import * as vscode from 'vscode';
import axios from 'axios';
import FormData from 'form-data';
import * as fs from 'fs';
import * as path from 'path';

// API client for the Code Recommendation Checker service
class CodeRecommendationClient {
  private apiUrl: string;
  private language: string;

  constructor() {
    const config = vscode.workspace.getConfiguration('codeRecommendationChecker');
    this.apiUrl = config.get('apiUrl') || 'http://localhost:8000';
    this.language = config.get('language') || 'English';
  }

  // Update configuration when settings change
  updateConfig() {
    const config = vscode.workspace.getConfiguration('codeRecommendationChecker');
    this.apiUrl = config.get('apiUrl') || 'http://localhost:8000';
    this.language = config.get('language') || 'English';
  }

  // Check if the API is available
  async checkHealth(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.apiUrl}/health`, { timeout: 5000 });
      return response.data.status === 'healthy';
    } catch (error: unknown) {
      console.error('Health check failed:', error);
      return false;
    }
  }

  // Analyze code via API
  async analyzeCode(code: string, filename: string): Promise<any> {
    try {
      const response = await axios.post(`${this.apiUrl}/analyze`, {
        code,
        filename,
        target_language: this.language
      });
      return response.data;
    } catch (error: unknown) {
      console.error('Code analysis failed:', error);
      if (error instanceof Error) {
        throw new Error(`Code analysis failed: ${error.message}`);
      } else {
        throw new Error('Code analysis failed: Unknown error');
      }
    }
  }

  // Upload file for analysis
  async analyzeFile(filePath: string): Promise<any> {
    try {
      const form = new FormData();
      form.append('file', fs.createReadStream(filePath));
      form.append('target_language', this.language);

      const response = await axios.post(`${this.apiUrl}/upload`, form, {
        headers: {
          ...form.getHeaders()
        }
      });
      return response.data;
    } catch (error: unknown) {
      console.error('File analysis failed:', error);
      if (error instanceof Error) {
        throw new Error(`File analysis failed: ${error.message}`);
      } else {
        throw new Error('File analysis failed: Unknown error');
      }
    }
  }
}

// Create and manage the results webview panel
class ResultsPanel {
  private static currentPanel: ResultsPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;

    // Clean up resources when panel is closed
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  // Create or show the panel
  public static createOrShow(extensionUri: vscode.Uri, title: string = 'Code Recommendations') {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    // If we already have a panel, show it
    if (ResultsPanel.currentPanel) {
      ResultsPanel.currentPanel.panel.reveal(column);
      ResultsPanel.currentPanel.panel.title = title;
      return ResultsPanel.currentPanel;
    }

    // Otherwise, create a new panel
    const panel = vscode.window.createWebviewPanel(
      'codeRecommendationResults',
      title,
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(extensionUri, 'media')
        ]
      }
    );

    ResultsPanel.currentPanel = new ResultsPanel(panel);
    return ResultsPanel.currentPanel;
  }

  // Update the panel content
  public update(results: any) {
    this.panel.webview.html = this.getHtmlForWebview(results);
  }

  // Clean up resources
  public dispose() {
    ResultsPanel.currentPanel = undefined;

    this.panel.dispose();

    while (this.disposables.length) {
      const disposable = this.disposables.pop();
      if (disposable) {
        disposable.dispose();
      }
    }
  }

  private parseRecommendations(recommendations: string): any {
  const categories = {
    performance: '',
    efficiency: '',
    greenit: '',
    design: ''
  };

  // Check if recommendations is empty or undefined
  if (!recommendations) {
    return categories;
  }

  // Split by category headers (🔶 followed by category name)
  const sections = recommendations.split(/🔶\s+/);
  
  // Process each section
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i].trim();
    
    // Skip empty sections
    if (!section) {
      continue;
    }
    
    // For the first section (before any 🔶), add to summary
    if (i === 0 && !section.match(/^(Performance|Efficiency|Green|Environmental|Design|Software)/i)) {
      continue;
    }
    
    // Determine category based on the first line
    const firstLine = section.split('\n')[0].toLowerCase();
    
    if (firstLine.includes('performance')) {
      categories.performance += '🔶 ' + section;
    } else if (firstLine.includes('efficiency')) {
      categories.efficiency += '🔶 ' + section;
    } else if (firstLine.includes('green') || firstLine.includes('environmental')) {
      categories.greenit += '🔶 ' + section;
    } else if (firstLine.includes('design') || firstLine.includes('software') || firstLine.includes('architecture')) {
      categories.design += '🔶 ' + section;
    }
  }

  return categories;
}


  // Format markdown for display
  private formatMarkdown(text: string): string {
    // Simple HTML escaping
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
      .replace(/\*\*(.*?)\*\*/g, '<span class="highlight">$1</span>'); // Bold text
  }

  // Render metrics as HTML
  private renderMetrics(metrics: any): string {
    if (!metrics || Object.keys(metrics).length === 0) {
      return '<div class="metric-card"><div class="metric-title">No metrics available</div></div>';
    }

    let html = '';
    
    // Display relevant metrics
    const displayMetrics = [
      { key: 'lines_of_code', label: 'Lines of Code' },
      { key: 'complexity', label: 'Complexity' },
      { key: 'maintainability', label: 'Maintainability' },
      { key: 'performance_score', label: 'Performance Score' },
      { key: 'efficiency_score', label: 'Efficiency Score' }
    ];

    for (const metric of displayMetrics) {
      if (metrics[metric.key] !== undefined) {
        html += `
          <div class="metric-card">
            <div class="metric-title">${metric.label}</div>
            <div>${metrics[metric.key]}</div>
          </div>
        `;
      }
    }

    // Add any other metrics not explicitly listed
    for (const key in metrics) {
      if (!displayMetrics.some(m => m.key === key) && 
          typeof metrics[key] !== 'object' && 
          key !== 'dependencies') {
        html += `
          <div class="metric-card">
            <div class="metric-title">${key.replace(/_/g, ' ')}</div>
            <div>${metrics[key]}</div>
          </div>
        `;
      }
    }

    return html;
  }

  // Render dependencies as HTML
  private renderDependencies(dependencies: any): string {
    if (!dependencies || !dependencies.dependencies || dependencies.dependencies.length === 0) {
      return '';
    }

    let html = '';
    const deps = dependencies.dependencies;
    
    html += `
      <div class="metric-card" style="width: 100%">
        <div class="metric-title">Dependencies (${deps.length})</div>
        <div style="display: flex; flex-wrap: wrap; gap: 5px;">
    `;

    for (const dep of deps) {
      html += `<span style="background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); padding: 2px 6px; border-radius: 3px;">${dep}</span>`;
    }

    html += `
        </div>
      </div>
    `;

    return html;
  }

  // Generate HTML for the webview
  private getHtmlForWebview(results: any): string {
  const recommendations = results.recommendations || 'No recommendations available';
  const language = results.language || 'unknown';
  const metrics = results.metrics || {};
  const dependencies = results.dependencies || {};

  // Parse recommendations to categorize them
  const categorized = this.parseRecommendations(recommendations);
  
  // Calculate summary statistics
  const issueCountsByCategory = {
    performance: (categorized.performance.match(/⚠️/g) || []).length,
    efficiency: (categorized.efficiency.match(/⚠️/g) || []).length,
    greenit: (categorized.greenit.match(/⚠️/g) || []).length,
    design: (categorized.design.match(/⚠️/g) || []).length
  };
  
  const totalIssues = Object.values(issueCountsByCategory).reduce((sum, count) => sum + count, 0);
  
  const recommendationCountsByCategory = {
    performance: (categorized.performance.match(/✅/g) || []).length,
    efficiency: (categorized.efficiency.match(/✅/g) || []).length,
    greenit: (categorized.greenit.match(/✅/g) || []).length,
    design: (categorized.design.match(/✅/g) || []).length
  };
  
  const totalRecommendations = Object.values(recommendationCountsByCategory).reduce((sum, count) => sum + count, 0);
  
  // Calculate health score (similar to the React component)
  const healthScore = Math.max(0, 100 - (totalIssues * 15));

  return `<!DOCTYPE html>
  <html lang="en">
  <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Code Recommendations</title>
      <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
      <style>
          body {
              font-family: var(--vscode-font-family);
              padding: 20px;
              color: var(--vscode-foreground);
          }
          .header {
              margin-bottom: 20px;
          }
          .tab-container {
              margin-bottom: 20px;
          }
          .tab-button {
              background-color: var(--vscode-button-secondaryBackground);
              color: var(--vscode-button-secondaryForeground);
              border: none;
              padding: 8px 16px;
              margin-right: 5px;
              cursor: pointer;
              border-radius: 3px;
          }
          .tab-button.active {
              background-color: var(--vscode-button-background);
              color: var(--vscode-button-foreground);
          }
          .tab-content {
              display: none;
              padding: 15px;
              background-color: var(--vscode-editor-background);
              border-radius: 3px;
              border: 1px solid var(--vscode-panel-border);
          }
          .tab-content.active {
              display: block;
          }
          .metrics-container {
              display: flex;
              flex-wrap: wrap;
              gap: 10px;
              margin-bottom: 20px;
          }
          .metric-card {
              background-color: var(--vscode-editor-background);
              border: 1px solid var(--vscode-panel-border);
              border-radius: 3px;
              padding: 10px;
              min-width: 150px;
          }
          .metric-title {
              font-weight: bold;
              margin-bottom: 5px;
          }
          pre {
              background-color: var(--vscode-textCodeBlock-background);
              padding: 10px;
              border-radius: 3px;
              overflow: auto;
          }
          code {
              font-family: var(--vscode-editor-font-family);
              font-size: var(--vscode-editor-font-size);
          }
          .highlight {
              color: var(--vscode-textLink-foreground);
              font-weight: bold;
          }
          .summary-header {
              background-color: var(--vscode-button-background);
              color: var(--vscode-button-foreground);
              padding: 15px;
              border-radius: 5px;
              margin-bottom: 20px;
              text-align: center;
          }
          .summary-stats {
              display: flex;
              justify-content: space-around;
              text-align: center;
          }
          .summary-stat {
              padding: 0 15px;
          }
          .summary-stat-value {
              font-size: 24px;
              font-weight: bold;
          }
          .summary-stat-label {
              font-size: 14px;
          }
          .charts-container {
              display: flex;
              flex-wrap: wrap;
              gap: 20px;
              margin-bottom: 20px;
          }
          .chart-container {
              flex: 1;
              min-width: 300px;
              background-color: var(--vscode-editor-background);
              border: 1px solid var(--vscode-panel-border);
              border-radius: 5px;
              padding: 15px;
          }
          .chart-title {
              text-align: center;
              margin-bottom: 10px;
              font-weight: bold;
          }
          .category-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
          }
          .category-table th, .category-table td {
              padding: 8px;
              text-align: left;
              border-bottom: 1px solid var(--vscode-panel-border);
          }
          .category-table th {
              background-color: var(--vscode-editor-background);
          }
          .badge {
              padding: 3px 8px;
              border-radius: 10px;
              font-size: 12px;
          }
          .badge-danger {
              background-color: #e74c3c;
              color: white;
          }
          .badge-info {
              background-color: #3498db;
              color: white;
          }
          .badge-success {
              background-color: #2ecc71;
              color: white;
          }
          .badge-warning {
              background-color: #f39c12;
              color: white;
          }
          .status-good {
              color: #2ecc71;
          }
          .status-warning {
              color: #f39c12;
          }
          .status-critical {
              color: #e74c3c;
          }
          .metrics-grid {
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
              gap: 15px;
              margin-top: 20px;
          }
          .metric-box {
              text-align: center;
              padding: 15px;
              background-color: var(--vscode-editor-background);
              border: 1px solid var(--vscode-panel-border);
              border-radius: 5px;
          }
          .metric-value {
              font-size: 24px;
              font-weight: bold;
              color: var(--vscode-textLink-foreground);
          }
          .metric-label {
              font-size: 12px;
              color: var(--vscode-descriptionForeground);
              margin-top: 5px;
          }
      </style>
  </head>
  <body>
      <div class="header">
          <h1>🚀 Code Recommendation Checker</h1>
          <p>Language detected: <strong>${language}</strong></p>
      </div>

      <div class="tab-container">
          <button class="tab-button active" onclick="openTab(event, 'summary')">Summary</button>
          <button class="tab-button" onclick="openTab(event, 'performance')">Performance</button>
          <button class="tab-button" onclick="openTab(event, 'efficiency')">Efficiency</button>
          <button class="tab-button" onclick="openTab(event, 'greenit')">Green IT</button>
          <button class="tab-button" onclick="openTab(event, 'design')">Design</button>
      </div>

      <div id="summary" class="tab-content active">
          <div class="summary-header">
              <h2>📊 Code Analysis Summary</h2>
              <div class="summary-stats">
                  <div class="summary-stat">
                      <div class="summary-stat-value">${totalIssues}</div>
                      <div class="summary-stat-label">Issues Found</div>
                  </div>
                  <div class="summary-stat">
                      <div class="summary-stat-value">${totalRecommendations}</div>
                      <div class="summary-stat-label">Recommendations</div>
                  </div>
                  <div class="summary-stat">
                      <div class="summary-stat-value">${language}</div>
                      <div class="summary-stat-label">Language Detected</div>
                  </div>
              </div>
          </div>

          <div class="charts-container">
              <div class="chart-container">
                  <div class="chart-title">Issues by Category</div>
                  <canvas id="issuesChart"></canvas>
              </div>
              <div class="chart-container">
                  <div class="chart-title">Code Health Score</div>
                  <canvas id="healthChart"></canvas>
              </div>
          </div>

          <h3>📋 Category Breakdown</h3>
          <table class="category-table">
              <thead>
                  <tr>
                      <th>Category</th>
                      <th>Issues</th>
                      <th>Recommendations</th>
                      <th>Status</th>
                  </tr>
              </thead>
              <tbody>
                  <tr>
                      <td><strong>Performance</strong></td>
                      <td><span class="badge ${issueCountsByCategory.performance > 0 ? 'badge-danger' : 'badge-success'}">${issueCountsByCategory.performance}</span></td>
                      <td><span class="badge badge-info">${recommendationCountsByCategory.performance}</span></td>
                      <td>
                          ${issueCountsByCategory.performance === 0 
                              ? '<span class="status-good">✅ Good</span>' 
                              : issueCountsByCategory.performance <= 2 
                                  ? '<span class="status-warning">⚠️ Needs Attention</span>' 
                                  : '<span class="status-critical">❌ Critical</span>'}
                      </td>
                  </tr>
                  <tr>
                      <td><strong>Efficiency</strong></td>
                      <td><span class="badge ${issueCountsByCategory.efficiency > 0 ? 'badge-danger' : 'badge-success'}">${issueCountsByCategory.efficiency}</span></td>
                      <td><span class="badge badge-info">${recommendationCountsByCategory.efficiency}</span></td>
                      <td>
                          ${issueCountsByCategory.efficiency === 0 
                              ? '<span class="status-good">✅ Good</span>' 
                              : issueCountsByCategory.efficiency <= 2 
                                  ? '<span class="status-warning">⚠️ Needs Attention</span>' 
                                  : '<span class="status-critical">❌ Critical</span>'}
                      </td>
                  </tr>
                  <tr>
                      <td><strong>Green IT</strong></td>
                      <td><span class="badge ${issueCountsByCategory.greenit > 0 ? 'badge-danger' : 'badge-success'}">${issueCountsByCategory.greenit}</span></td>
                      <td><span class="badge badge-info">${recommendationCountsByCategory.greenit}</span></td>
                      <td>
                          ${issueCountsByCategory.greenit === 0 
                              ? '<span class="status-good">✅ Good</span>' 
                              : issueCountsByCategory.greenit <= 2 
                                  ? '<span class="status-warning">⚠️ Needs Attention</span>' 
                                  : '<span class="status-critical">❌ Critical</span>'}
                      </td>
                  </tr>
                  <tr>
                      <td><strong>Design</strong></td>
                      <td><span class="badge ${issueCountsByCategory.design > 0 ? 'badge-danger' : 'badge-success'}">${issueCountsByCategory.design}</span></td>
                      <td><span class="badge badge-info">${recommendationCountsByCategory.design}</span></td>
                      <td>
                          ${issueCountsByCategory.design === 0 
                              ? '<span class="status-good">✅ Good</span>' 
                              : issueCountsByCategory.design <= 2 
                                  ? '<span class="status-warning">⚠️ Needs Attention</span>' 
                                  : '<span class="status-critical">❌ Critical</span>'}
                      </td>
                  </tr>
              </tbody>
          </table>

          ${Object.keys(metrics).length > 0 ? `
          <h3>📈 Detailed Metrics</h3>
          <div class="metrics-grid">
              ${Object.entries(metrics).map(([key, value]) => `
                  <div class="metric-box">
                      <div class="metric-value">${value}</div>
                      <div class="metric-label">${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</div>
                  </div>
              `).join('')}
          </div>
          ` : ''}

          <h3>Summary of Recommendations</h3>
          <pre><code>${this.formatMarkdown(recommendations)}</code></pre>
      </div>

      <div id="performance" class="tab-content">
          <h2>Performance Recommendations</h2>
          <pre><code>${this.formatMarkdown(categorized.performance || 'No performance recommendations found.')}</code></pre>
      </div>

      <div id="efficiency" class="tab-content">
          <h2>Efficiency Recommendations</h2>
          <pre><code>${this.formatMarkdown(categorized.efficiency || 'No efficiency recommendations found.')}</code></pre>
      </div>

      <div id="greenit" class="tab-content">
          <h2>Green IT Recommendations</h2>
          <pre><code>${this.formatMarkdown(categorized.greenit || 'No Green IT recommendations found.')}</code></pre>
      </div>

      <div id="design" class="tab-content">
          <h2>Design Recommendations</h2>
          <pre><code>${this.formatMarkdown(categorized.design || 'No design recommendations found.')}</code></pre>
      </div>

            <script>
          function openTab(evt, tabName) {
              var i, tabcontent, tablinks;
              
              // Hide all tab content
              tabcontent = document.getElementsByClassName("tab-content");
              for (i = 0; i < tabcontent.length; i++) {
                  tabcontent[i].className = tabcontent[i].className.replace(" active", "");
              }
              
              // Remove active class from all tab buttons
              tablinks = document.getElementsByClassName("tab-button");
              for (i = 0; i < tablinks.length; i++) {
                  tablinks[i].className = tablinks[i].className.replace(" active", "");
              }
              
              // Show the current tab and add active class to the button
              document.getElementById(tabName).className += " active";
              evt.currentTarget.className += " active";
          }

          // Create charts when the page loads
          document.addEventListener('DOMContentLoaded', function() {
              // Issues by Category Chart
              const issuesCtx = document.getElementById('issuesChart').getContext('2d');
              new Chart(issuesCtx, {
                  type: 'bar',
                  data: {
                      labels: ['Performance', 'Efficiency', 'Green IT', 'Design'],
                      datasets: [{
                          label: 'Number of Issues',
                          data: [
                              ${issueCountsByCategory.performance},
                              ${issueCountsByCategory.efficiency},
                              ${issueCountsByCategory.greenit},
                              ${issueCountsByCategory.design}
                          ],
                          backgroundColor: [
                              'rgba(255, 99, 132, 0.8)',
                              'rgba(54, 162, 235, 0.8)',
                              'rgba(75, 192, 192, 0.8)',
                              'rgba(153, 102, 255, 0.8)'
                          ],
                          borderColor: [
                              'rgba(255, 99, 132, 1)',
                              'rgba(54, 162, 235, 1)',
                              'rgba(75, 192, 192, 1)',
                              'rgba(153, 102, 255, 1)'
                          ],
                          borderWidth: 1
                      }]
                  },
                  options: {
                      responsive: true,
                      plugins: {
                          legend: {
                              display: false
                          }
                      },
                      scales: {
                          y: {
                              beginAtZero: true,
                              ticks: {
                                  stepSize: 1
                              }
                          }
                      }
                  }
              });

              // Health Score Chart
              const healthCtx = document.getElementById('healthChart').getContext('2d');
              new Chart(healthCtx, {
                  type: 'doughnut',
                  data: {
                      labels: ['Healthy Code', 'Issues Found'],
                      datasets: [{
                          data: [${healthScore}, ${100 - healthScore}],
                          backgroundColor: [
                              'rgba(75, 192, 192, 0.8)',
                              'rgba(255, 99, 132, 0.8)'
                          ],
                          borderColor: [
                              'rgba(75, 192, 192, 1)',
                              'rgba(255, 99, 132, 1)'
                          ],
                          borderWidth: 2
                      }]
                  },
                  options: {
                      responsive: true,
                      plugins: {
                          legend: {
                              position: 'bottom'
                          }
                      },
                      cutout: '60%'
                  }
              });
          });
      </script>
  </body>
  </html>`;
}}


// Main extension activation function
export function activate(context: vscode.ExtensionContext) {
  console.log('Code Recommendation Checker extension is now active');

  // Create API client
  const client = new CodeRecommendationClient();

  // Create status bar item
    // Create status bar item
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.text = "$(rocket) Analyze Code";
  statusBarItem.tooltip = "Analyze current file for code recommendations";
  statusBarItem.command = 'code-recommendation-checker.analyzeCurrentFile';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('code-recommendation-checker.analyzeCurrentFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
      }

      const document = editor.document;
      const filePath = document.uri.fsPath;
      const fileName = path.basename(filePath);

      // Check if API is available
      const isHealthy = await client.checkHealth();
      if (!isHealthy) {
        vscode.window.showErrorMessage('Code Recommendation service is not available. Please check your connection and settings.');
        return;
      }

      // Show progress
      vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `Analyzing ${fileName}...`,
        cancellable: false
      }, async (progress) => {
        try {
          progress.report({ increment: 0, message: 'Starting analysis...' });

          let results;
          if (document.getText().length > 100000) {
            // For large files, use file upload
            progress.report({ increment: 20, message: 'Large file detected, uploading...' });
            results = await client.analyzeFile(filePath);
          } else {
            // For smaller files, use direct code analysis
            progress.report({ increment: 20, message: 'Analyzing code...' });
            results = await client.analyzeCode(document.getText(), fileName);
          }

          progress.report({ increment: 80, message: 'Processing results...' });

          // Show results in webview
          const panel = ResultsPanel.createOrShow(context.extensionUri, `Analysis: ${fileName}`);
          panel.update(results);

          return results;
        } catch (error: unknown) {
          let errorMessage = 'Unknown error';
          if (error instanceof Error) {
            errorMessage = error.message;
          } else if (typeof error === 'string') {
            errorMessage = error;
          }
          vscode.window.showErrorMessage(`Analysis failed: ${errorMessage}`);
          throw error;
        }
      });
    }),

    vscode.commands.registerCommand('code-recommendation-checker.analyzeSelectedCode', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
      }

      const selection = editor.selection;
      if (selection.isEmpty) {
        vscode.window.showWarningMessage('No code selected');
        return;
      }

      const document = editor.document;
      const selectedText = document.getText(selection);
      const fileName = path.basename(document.uri.fsPath);

      // Check if API is available
      const isHealthy = await client.checkHealth();
      if (!isHealthy) {
        vscode.window.showErrorMessage('Code Recommendation service is not available. Please check your connection and settings.');
        return;
      }

      // Show progress
      vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'Analyzing selected code...',
        cancellable: false
      }, async (progress) => {
        try {
          progress.report({ increment: 20, message: 'Analyzing code...' });
          
          const results = await client.analyzeCode(selectedText, `${fileName} (selection)`);
          
          progress.report({ increment: 80, message: 'Processing results...' });

          // Show results in webview
          const panel = ResultsPanel.createOrShow(context.extensionUri, `Analysis: ${fileName} (selection)`);
          panel.update(results);

          return results;
        } catch (error: unknown) {
          let errorMessage = 'Unknown error';
          if (error instanceof Error) {
            errorMessage = error.message;
          } else if (typeof error === 'string') {
            errorMessage = error;
          }
          vscode.window.showErrorMessage(`Analysis failed: ${errorMessage}`);
          throw error;
        }
      });
    })
  );

  // Watch for configuration changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('codeRecommendationChecker')) {
        client.updateConfig();
      }
    })
  );
}

// Extension deactivation function
export function deactivate() {}
