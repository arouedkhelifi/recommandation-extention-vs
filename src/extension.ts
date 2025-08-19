import * as vscode from 'vscode';
import axios from 'axios';

export function activate(context: vscode.ExtensionContext) {
    let disposable = vscode.commands.registerCommand('extension.analyzeCode', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showErrorMessage('No active editor found.');
            return;
        }

        const selection = editor.selection;
        const code = editor.document.getText(selection.isEmpty ? undefined : selection);

        if (!code.trim()) {
            vscode.window.showErrorMessage('No code selected or in document.');
            return;
        }

        vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: "Analyzing code with RAG...",
            cancellable: false
        }, async () => {
            try {
                const response = await axios.post('http://127.0.0.1:8000/analyze', {
                    code_text: code,
                    lang: "English"
                }, {
                    headers: { 'Content-Type': 'application/json' }
                });

                const recommendations = response.data;

                const panel = vscode.window.createWebviewPanel(
                    'ragResults',
                    'RAG Recommendations',
                    vscode.ViewColumn.One,
                    { enableScripts: true }
                );

                panel.webview.html = getWebviewContent(recommendations);

            } catch (error: any) {
                vscode.window.showErrorMessage(`Error: ${error.message}`);
            }
        });
    });

    context.subscriptions.push(disposable);
}

function getWebviewContent(data: any) {
    const tabs = ["Performance", "Efficiency", "Security", "Green IT", "Architecture"];

    const tabHeaders = tabs.map((tab, i) =>
        `<button class="tablinks" onclick="openTab(event, '${tab}')" ${i === 0 ? 'id="defaultOpen"' : ''}>${tab}</button>`
    ).join('');

    const tabContents = tabs.map(tab => `
        <div id="${tab}" class="tabcontent">
            <h2>${tab}</h2>
            <pre>${escapeHtml(JSON.stringify(data[tab] || "No recommendations", null, 2))}</pre>
        </div>
    `).join('');

    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            body { font-family: Arial, sans-serif; margin: 0; padding: 0; }
            .tab { overflow: hidden; border-bottom: 1px solid #ccc; background-color: #f1f1f1; }
            .tab button {
                background-color: inherit;
                border: none;
                outline: none;
                cursor: pointer;
                padding: 10px 16px;
                transition: background-color 0.3s;
                font-size: 14px;
            }
            .tab button:hover { background-color: #ddd; }
            .tab button.active { background-color: #ccc; }
            .tabcontent {
                display: none;
                padding: 12px;
                border-top: none;
            }
            pre {
                background: #1e1e1e;
                color: #d4d4d4;
                padding: 10px;
                border-radius: 4px;
                overflow-x: auto;
            }
        </style>
    </head>
    <body>
        <div class="tab">${tabHeaders}</div>
        ${tabContents}

        <script>
            function openTab(evt, tabName) {
                const tabcontent = document.getElementsByClassName("tabcontent");
                for (let i = 0; i < tabcontent.length; i++) {
                    tabcontent[i].style.display = "none";
                }
                const tablinks = document.getElementsByClassName("tablinks");
                for (let i = 0; i < tablinks.length; i++) {
                    tablinks[i].className = tablinks[i].className.replace(" active", "");
                }
                document.getElementById(tabName).style.display = "block";
                evt.currentTarget.className += " active";
            }
            document.getElementById("defaultOpen").click();
        </script>
    </body>
    </html>
    `;
}

// Escape HTML to avoid issues with < and >
function escapeHtml(unsafe: string) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

export function deactivate() {}
