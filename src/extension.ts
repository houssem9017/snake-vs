import * as vscode from 'vscode';
import { SnakeViewProvider } from './webview/provider';
import {
  SnakeGameState, Direction, Speed, HighScoreEntry
} from './game/types';
import {
  createGameState, tick, setDirection, togglePause, startGame, getEffectiveIntervalMs
} from './game/game';

let provider: SnakeViewProvider;
let currentGame: SnakeGameState | null = null;
let gameInterval: ReturnType<typeof setInterval> | null = null;
let timerInterval: ReturnType<typeof setInterval> | null = null;
let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
  provider = new SnakeViewProvider(context.extensionUri);
  provider.setMessageHandler((message) => handleWebviewMessage(context, message));

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(SnakeViewProvider.viewId, provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'snake-vs.newGame';
  context.subscriptions.push(statusBarItem);

  context.subscriptions.push(
    vscode.commands.registerCommand('snake-vs.newGame', () => handleNewGame(context))
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('snake-vs.highScores', () => handleHighScores(context))
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('snake-vs.settings', () => handleSettings())
  );

  provider.showWelcome();
  updateStatusBar();
}

function handleWebviewMessage(context: vscode.ExtensionContext, message: { type: string; payload?: unknown }) {
  switch (message.type) {
    case 'ready':
      if (currentGame) {
        provider.updateGameState(currentGame);
      }
      break;
    case 'newGame':
      handleNewGame(context);
      break;
    case 'highScores':
      handleHighScores(context);
      break;
    case 'settings':
      handleSettings();
      break;
    case 'menu':
      if (currentGame && currentGame.status === 'playing') {
        currentGame = togglePause(currentGame);
        stopGameLoop();
        stopTimer();
      }
      provider.showWelcome();
      break;
    case 'pause':
      if (!currentGame) {break;}
      currentGame = togglePause(currentGame);
      provider.updateGameState(currentGame);
      if (currentGame.status === 'paused') {
        stopGameLoop();
        stopTimer();
      } else if (currentGame.status === 'playing') {
        startGameLoop(context);
        startTimer();
      }
      break;
    case 'restart':
      handleNewGame(context);
      break;
    case 'setSpeed':
      handleSetSpeed(message.payload);
      break;
    case 'direction':
      handleDirection(context, message.payload);
      break;
  }
}

function handleDirection(context: vscode.ExtensionContext, payload: unknown) {
  if (!currentGame || currentGame.status !== 'playing') {return;}
  const args = payload as unknown[];
  const dir = args[0] as Direction;
  currentGame = setDirection(currentGame, dir);
}

function handleNewGame(context: vscode.ExtensionContext) {
  stopGameLoop();
  stopTimer();

  const config = vscode.workspace.getConfiguration('snake-vs');
  const gridSize = config.get<number>('gridSize', 15);
  const speed = config.get<Speed>('speed', 'medium');
  const wrapMode = config.get<boolean>('wrapMode', true);
  const enableWalls = config.get<boolean>('enableWalls', false);

  currentGame = createGameState(gridSize, speed, wrapMode, enableWalls);
  currentGame = startGame(currentGame);
  provider.updateGameState(currentGame);
  startGameLoop(context);
  startTimer();
  updateStatusBar();
}

function handleHighScores(context: vscode.ExtensionContext) {
  const scores = context.globalState.get<HighScoreEntry[]>('snake-vs.highScores', []);
  provider.showHighScores(scores);
}

function handleSetSpeed(payload: unknown) {
  const args = payload as unknown[];
  const speed = args[0] as Speed;
  if (['slow', 'medium', 'fast', 'insane'].includes(speed)) {
    vscode.workspace.getConfiguration('snake-vs').update('speed', speed, vscode.ConfigurationTarget.Global);
  }
}

function handleSettings() {
  vscode.commands.executeCommand('workbench.action.openSettings', 'snake-vs');
}

function startGameLoop(context: vscode.ExtensionContext) {
  stopGameLoop();
  if (!currentGame) {return;}

  let currentInterval = getEffectiveIntervalMs(currentGame.speed, currentGame.level);

  const tickFn = () => {
    if (!currentGame || currentGame.status !== 'playing') {return;}
    currentGame = tick(currentGame);
    provider.updateGameState(currentGame);

    if (currentGame.status === 'lost' || currentGame.status === 'won') {
      stopGameLoop();
      stopTimer();
      handleGameEnd(context);
      return;
    }

    const newInterval = getEffectiveIntervalMs(currentGame.speed, currentGame.level);
    if (newInterval !== currentInterval) {
      currentInterval = newInterval;
      clearInterval(gameInterval!);
      gameInterval = setInterval(tickFn, newInterval);
    }
  };

  gameInterval = setInterval(tickFn, currentInterval);
}

function stopGameLoop() {
  if (gameInterval) { clearInterval(gameInterval); gameInterval = null; }
}

function startTimer() {
  stopTimer();
  timerInterval = setInterval(() => {
    if (currentGame && currentGame.status === 'playing') {
      currentGame = { ...currentGame, time: currentGame.time + 1 };
      provider.updateGameState(currentGame);
      updateStatusBar();
    }
  }, 1000);
}

function stopTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

function handleGameEnd(context: vscode.ExtensionContext) {
  if (!currentGame) {return;}
  const scores = context.globalState.get<HighScoreEntry[]>('snake-vs.highScores', []);
  scores.push({
    score: currentGame.score,
    level: currentGame.level,
    date: new Date().toISOString().slice(0, 10),
  });
  // Keep top 20
  scores.sort((a, b) => b.score - a.score);
  if (scores.length > 20) {scores.length = 20;}
  context.globalState.update('snake-vs.highScores', scores);

  if (currentGame.status === 'won') {
    vscode.window.showInformationMessage(`You Won! Score: ${currentGame.score}`);
  } else {
    vscode.window.showInformationMessage(`Game Over! Score: ${currentGame.score}`);
  }
  updateStatusBar();
}

function updateStatusBar() {
  if (currentGame && (currentGame.status === 'playing' || currentGame.status === 'paused')) {
    statusBarItem.text = `🐍 ${currentGame.score}`;
    statusBarItem.tooltip = `Snake VS - Level ${currentGame.level} - Score: ${currentGame.score}`;
  } else {
    statusBarItem.text = '🐍 Snake';
    statusBarItem.tooltip = 'Click to start a new game';
  }
  statusBarItem.show();
}

export function deactivate() {
  stopGameLoop();
  stopTimer();
}
