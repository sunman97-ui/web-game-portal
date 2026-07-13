/**
 * DOM UI overlays for Striker: menus, HUD, aim reticle, power meter, outcomes, results.
 * Creates and manages HTML elements overlaid on the game canvas.
 */

import { GOAL_WIDTH } from './logic/constants';
import type { MatchOutcome } from './logic/match';

export interface UIManager {
  // Menu
  showMenuButtons(onTraining: () => void, onMatch: () => void, onExit: () => void): void;
  hideMenuButtons(): void;

  // Match HUD
  updateMatchHUD(round: number, playerGoals: number, keeperStops: number): void;
  hideMatchHUD(): void;

  // Results screen
  showResultsScreen(
    outcome: MatchOutcome,
    playerGoals: number,
    keeperStops: number,
    ratingBefore: number,
    ratingAfter: number,
    onContinue: () => void
  ): void;
  hideResultsScreen(): void;

  // Shot HUD
  updateAimReticle(aimX: number): void;
  hideAimReticle(): void;
  updatePowerMeter(power: number): void;
  hidePowerMeter(): void;
  showOutcome(outcome: 'goal' | 'save' | 'miss' | 'post'): void;
  hideOutcome(): void;

  dispose(): void;
}

/** Create UI overlay manager. */
export function createUI(container: HTMLElement): UIManager {
  // Create container for overlays
  const uiContainer = document.createElement('div');
  uiContainer.style.position = 'absolute';
  uiContainer.style.top = '0';
  uiContainer.style.left = '0';
  uiContainer.style.width = '100%';
  uiContainer.style.height = '100%';
  uiContainer.style.pointerEvents = 'none';
  container.appendChild(uiContainer);

  // === Menu Buttons ===
  const menuPanel = document.createElement('div');
  menuPanel.style.position = 'absolute';
  menuPanel.style.top = '50%';
  menuPanel.style.left = '50%';
  menuPanel.style.transform = 'translate(-50%, -50%)';
  menuPanel.style.background = 'rgba(0, 0, 0, 0.8)';
  menuPanel.style.padding = '40px';
  menuPanel.style.borderRadius = '10px';
  menuPanel.style.textAlign = 'center';
  menuPanel.style.display = 'none';
  menuPanel.style.zIndex = '200';
  menuPanel.style.pointerEvents = 'auto';
  uiContainer.appendChild(menuPanel);

  const menuTitle = document.createElement('h1');
  menuTitle.textContent = 'Striker';
  menuTitle.style.color = 'white';
  menuTitle.style.marginBottom = '30px';
  menuPanel.appendChild(menuTitle);

  const buttonStyle = {
    display: 'block',
    width: '200px',
    padding: '12px',
    margin: '10px auto',
    background: '#007acc',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '16px',
    fontWeight: 'bold',
  };

  const trainingBtn = document.createElement('button');
  trainingBtn.textContent = 'Training';
  Object.assign(trainingBtn.style, buttonStyle);
  menuPanel.appendChild(trainingBtn);

  const matchBtn = document.createElement('button');
  matchBtn.textContent = 'Match';
  Object.assign(matchBtn.style, buttonStyle);
  menuPanel.appendChild(matchBtn);

  const exitBtn = document.createElement('button');
  exitBtn.textContent = 'Exit';
  Object.assign(exitBtn.style, buttonStyle);
  exitBtn.style.background = '#cc0000';
  menuPanel.appendChild(exitBtn);

  // === Match HUD ===
  const matchHUD = document.createElement('div');
  matchHUD.style.position = 'absolute';
  matchHUD.style.top = '20px';
  matchHUD.style.left = '20px';
  matchHUD.style.color = 'white';
  matchHUD.style.fontSize = '18px';
  matchHUD.style.fontWeight = 'bold';
  matchHUD.style.display = 'none';
  matchHUD.style.textShadow = '2px 2px 4px rgba(0, 0, 0, 0.8)';
  uiContainer.appendChild(matchHUD);

  // === Results Screen ===
  const resultsPanel = document.createElement('div');
  resultsPanel.style.position = 'absolute';
  resultsPanel.style.top = '50%';
  resultsPanel.style.left = '50%';
  resultsPanel.style.transform = 'translate(-50%, -50%)';
  resultsPanel.style.background = 'rgba(0, 0, 0, 0.9)';
  resultsPanel.style.padding = '40px';
  resultsPanel.style.borderRadius = '10px';
  resultsPanel.style.textAlign = 'center';
  resultsPanel.style.color = 'white';
  resultsPanel.style.display = 'none';
  resultsPanel.style.zIndex = '200';
  resultsPanel.style.pointerEvents = 'auto';
  resultsPanel.style.minWidth = '300px';
  uiContainer.appendChild(resultsPanel);

  const resultsTitle = document.createElement('h2');
  resultsTitle.style.marginBottom = '20px';
  resultsPanel.appendChild(resultsTitle);

  const resultsContent = document.createElement('div');
  resultsContent.style.marginBottom = '20px';
  resultsContent.style.fontSize = '16px';
  resultsContent.style.lineHeight = '1.8';
  resultsPanel.appendChild(resultsContent);

  const continueBtn = document.createElement('button');
  continueBtn.textContent = 'Continue';
  Object.assign(continueBtn.style, buttonStyle);
  resultsPanel.appendChild(continueBtn);

  // === Aim Reticle ===
  const aimReticle = document.createElement('div');
  aimReticle.style.position = 'absolute';
  aimReticle.style.bottom = '10%';
  aimReticle.style.left = '50%';
  aimReticle.style.width = '8px';
  aimReticle.style.height = '8px';
  aimReticle.style.background = 'rgba(255, 0, 0, 0.7)';
  aimReticle.style.borderRadius = '50%';
  aimReticle.style.transform = 'translateX(-50%)';
  aimReticle.style.display = 'none';
  uiContainer.appendChild(aimReticle);

  // === Power Meter ===
  const powerMeterContainer = document.createElement('div');
  powerMeterContainer.style.position = 'absolute';
  powerMeterContainer.style.bottom = '8%';
  powerMeterContainer.style.left = '50%';
  powerMeterContainer.style.transform = 'translateX(-50%)';
  powerMeterContainer.style.width = '200px';
  powerMeterContainer.style.height = '20px';
  powerMeterContainer.style.background = 'rgba(0, 0, 0, 0.5)';
  powerMeterContainer.style.border = '2px solid white';
  powerMeterContainer.style.borderRadius = '4px';
  powerMeterContainer.style.overflow = 'hidden';
  powerMeterContainer.style.display = 'none';
  uiContainer.appendChild(powerMeterContainer);

  const powerMeterFill = document.createElement('div');
  powerMeterFill.style.position = 'absolute';
  powerMeterFill.style.left = '0';
  powerMeterFill.style.top = '0';
  powerMeterFill.style.height = '100%';
  powerMeterFill.style.width = '0%';
  powerMeterFill.style.background = 'linear-gradient(to right, #00ff00, #ffff00, #ff6600)';
  powerMeterFill.style.transition = 'width 0.05s linear';
  powerMeterContainer.appendChild(powerMeterFill);

  // === Outcome Display ===
  const outcomeDisplay = document.createElement('div');
  outcomeDisplay.style.position = 'absolute';
  outcomeDisplay.style.top = '50%';
  outcomeDisplay.style.left = '50%';
  outcomeDisplay.style.transform = 'translate(-50%, -50%)';
  outcomeDisplay.style.fontSize = '48px';
  outcomeDisplay.style.fontWeight = 'bold';
  outcomeDisplay.style.textAlign = 'center';
  outcomeDisplay.style.color = 'white';
  outcomeDisplay.style.textShadow = '2px 2px 8px rgba(0, 0, 0, 0.8)';
  outcomeDisplay.style.display = 'none';
  outcomeDisplay.style.zIndex = '100';
  uiContainer.appendChild(outcomeDisplay);

  return {
    showMenuButtons(onTraining, onMatch, onExit) {
      trainingBtn.onclick = onTraining;
      matchBtn.onclick = onMatch;
      exitBtn.onclick = onExit;
      menuPanel.style.display = 'block';
    },

    hideMenuButtons() {
      menuPanel.style.display = 'none';
    },

    updateMatchHUD(round, playerGoals, keeperStops) {
      matchHUD.innerHTML = `Round ${round}/5<br>Goals: ${playerGoals} | Stops: ${keeperStops}`;
      matchHUD.style.display = 'block';
    },

    hideMatchHUD() {
      matchHUD.style.display = 'none';
    },

    showResultsScreen(outcome, playerGoals, keeperStops, ratingBefore, ratingAfter, onContinue) {
      const outcomeText = outcome === 'player-win' ? '🎉 YOU WIN!' : '😢 YOU LOSE';
      const ratingChange = ratingAfter - ratingBefore;
      const ratingChangeText = ratingChange > 0 ? `+${ratingChange}` : `${ratingChange}`;

      resultsTitle.textContent = outcomeText;
      resultsTitle.style.color = outcome === 'player-win' ? '#00ff00' : '#ff6b6b';

      resultsContent.innerHTML = `
        <div>Goals: ${playerGoals}</div>
        <div>Stops: ${keeperStops}</div>
        <div style="margin-top: 20px; font-size: 18px;">
          Rating: ${ratingBefore} → ${ratingAfter} (${ratingChangeText})
        </div>
      `;

      continueBtn.onclick = onContinue;
      resultsPanel.style.display = 'block';
    },

    hideResultsScreen() {
      resultsPanel.style.display = 'none';
    },

    updateAimReticle(aimX: number) {
      const goalWidthPixels = container.clientWidth * 0.5;
      const pixelOffset = (aimX / GOAL_WIDTH) * goalWidthPixels;
      aimReticle.style.transform = `translateX(calc(-50% + ${pixelOffset}px))`;
      aimReticle.style.display = 'block';
    },

    hideAimReticle() {
      aimReticle.style.display = 'none';
    },

    updatePowerMeter(power: number) {
      powerMeterFill.style.width = `${Math.max(0, Math.min(100, power))}%`;
      powerMeterContainer.style.display = 'block';
    },

    hidePowerMeter() {
      powerMeterContainer.style.display = 'none';
    },

    showOutcome(outcome: string) {
      let text = '';
      let color = 'white';
      if (outcome === 'goal') {
        text = 'GOAL!';
        color = '#00ff00';
      } else if (outcome === 'save') {
        text = 'SAVE!';
        color = '#ff6b6b';
      } else if (outcome === 'miss') {
        text = 'MISS';
        color = '#ffaa00';
      } else if (outcome === 'post') {
        text = 'HIT POST!';
        color = '#ffff00';
      }
      outcomeDisplay.textContent = text;
      outcomeDisplay.style.color = color;
      outcomeDisplay.style.display = 'block';
    },

    hideOutcome() {
      outcomeDisplay.style.display = 'none';
    },

    dispose() {
      if (uiContainer.parentElement) {
        uiContainer.parentElement.removeChild(uiContainer);
      }
    },
  };
}
