/**
 * DOM UI overlays for Striker: aim reticle, power meter, outcome display.
 * Creates and manages HTML elements overlaid on the game canvas.
 */

import { GOAL_WIDTH } from './logic/constants';

export interface UIManager {
  updateAimReticle(aimX: number): void;
  updatePowerMeter(power: number): void;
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
    updateAimReticle(aimX: number) {
      // Map aimX (-GOAL_WIDTH/2 to GOAL_WIDTH/2) to screen position
      // Assuming 16:9 aspect ratio, goal width spans middle portion of screen
      const goalWidthPixels = window.innerWidth * 0.5; // rough estimate
      const pixelOffset = (aimX / GOAL_WIDTH) * goalWidthPixels;
      aimReticle.style.transform = `translateX(calc(-50% + ${pixelOffset}px))`;
      aimReticle.style.display = 'block';
    },

    updatePowerMeter(power: number) {
      powerMeterFill.style.width = `${Math.max(0, Math.min(100, power))}%`;
      powerMeterContainer.style.display = 'block';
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
