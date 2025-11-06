import Phaser from 'phaser';

import { key } from '../constants';
import { Player } from './Player';

interface HistoryState {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  timestamp: number;
}

export class TimeReverserCharacter extends Player {
  private history: HistoryState[] = [];
  private readonly HISTORY_DURATION = 2000; // Store 2 seconds of history
  private readonly REWIND_AMOUNT = 500; // Jump back 500ms
  private isRewinding = false;
  private rewindKey?: Phaser.Input.Keyboard.Key;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture = key.spritesheet.player,
    frame?: number,
  ) {
    super(scene, x, y, texture, frame);

    // Set tint to identify this character (blue for time manipulation)
    this.setTint(0x4444ff);

    // Add rewind key (E key)
    this.rewindKey = this.scene.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.E,
    );
  }

  update() {
    super.update();

    // Record current state to history
    const currentTime = this.scene.time.now;
    this.history.push({
      x: this.x,
      y: this.y,
      velocityX: this.body.velocity.x,
      velocityY: this.body.velocity.y,
      timestamp: currentTime,
    });

    // Remove old history entries (keep only HISTORY_DURATION ms)
    this.history = this.history.filter(
      (state) => currentTime - state.timestamp < this.HISTORY_DURATION,
    );

    // Check for rewind key press
    if (
      this.rewindKey &&
      Phaser.Input.Keyboard.JustDown(this.rewindKey) &&
      !this.isRewinding
    ) {
      this.rewindTime();
    }
  }

  private rewindTime() {
    const currentTime = this.scene.time.now;
    const targetTime = currentTime - this.REWIND_AMOUNT;

    // Find the closest history state to the target time
    let closestState: HistoryState | null = null;
    let closestDiff = Infinity;

    for (const state of this.history) {
      const diff = Math.abs(state.timestamp - targetTime);
      if (diff < closestDiff) {
        closestDiff = diff;
        closestState = state;
      }
    }

    if (closestState) {
      // Restore position and velocity
      this.x = closestState.x;
      this.y = closestState.y;
      this.body.setVelocity(closestState.velocityX, closestState.velocityY);

      // Visual feedback
      this.isRewinding = true;
      const originalTint = this.tintTopLeft;
      this.setTint(0xffffff);

      // Flash effect
      this.scene.time.delayedCall(100, () => {
        this.setTint(originalTint);
        this.isRewinding = false;
      });

      // Create a particle effect at the rewind location
      this.createRewindEffect();
    }
  }

  private createRewindEffect() {
    // Create a simple visual effect for time reversal
    const circle = this.scene.add.circle(this.x, this.y, 30, 0x4444ff, 0.5);
    this.scene.tweens.add({
      targets: circle,
      scale: 2,
      alpha: 0,
      duration: 300,
      onComplete: () => circle.destroy(),
    });
  }
}
