import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { SnakeGameState } from '../game/types';

export interface WebviewMessage {
  type: string;
  payload?: unknown;
}

export class SnakeViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewId = 'snake-vs.gameView';
  private _view?: vscode.WebviewView;
  private _messageHandler?: (message: WebviewMessage) => void;
  private _iconUri?: vscode.Uri;

  constructor(private readonly _extensionUri: vscode.Uri) {}

  public setMessageHandler(handler: (message: WebviewMessage) => void) {
    this._messageHandler = handler;
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri],
    };
    this._iconUri = webviewView.webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'icon.png')
    );
    webviewView.webview.html = this._getHtml();

    webviewView.webview.onDidReceiveMessage(
      (message: WebviewMessage) => {
        if (this._messageHandler) {
          this._messageHandler(message);
        }
      },
      undefined
    );
  }

  public postMessage(message: { type: string; payload?: unknown }) {
    this._view?.webview.postMessage(message);
  }

  public updateGameState(state: SnakeGameState) {
    this.postMessage({ type: 'gameState', payload: this._serializeGameState(state) });
  }

  public showWelcome() {
    const speed = vscode.workspace.getConfiguration('snake-vs').get<string>('speed', 'medium');
    this.postMessage({
      type: 'welcome',
      payload: { speed, iconUri: this._iconUri?.toString() },
    });
  }

  public showHighScores(scores: unknown) {
    this.postMessage({ type: 'highScores', payload: scores });
  }

  private _serializeGameState(state: SnakeGameState): unknown {
    return {
      grid: state.grid.map(row => row.map(cell => cell.type)),
      snake: state.snake,
      food: state.food,
      score: state.score,
      status: state.status,
      speed: state.speed,
      gridSize: state.gridSize,
      level: state.level,
      wrapMode: state.wrapMode,
      enableWalls: state.enableWalls,
      obstacles: state.obstacles,
      time: state.time,
    };
  }

  private _getHtml(): string {
    if (!this._view) { return this._getErrorHtml(); }

    const webview = this._view.webview;
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview', 'style.css')
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview', 'main.js')
    );

    const scriptPath = path.join(this._extensionUri.fsPath, 'dist', 'webview', 'main.js');
    if (!fs.existsSync(scriptPath)) { return this._getLoadingHtml(); }

    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <link href="${styleUri}" rel="stylesheet">
  <title>Snake VS</title>
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  private _getLoadingHtml(): string {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:var(--vscode-editor-background);color:var(--vscode-foreground);font-family:var(--vscode-font-family);">
<div>Loading Snake VS...<br><small>Run <code>npm run compile</code> to build.</small></div></body></html>`;
  }

  private _getErrorHtml(): string {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:var(--vscode-editor-background);color:var(--vscode-foreground);">
<div>Error loading Snake VS</div></body></html>`;
  }
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
