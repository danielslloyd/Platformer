import Phaser from 'phaser';

import { key } from '../constants';
import { Player } from './Player';

interface MovementState {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  accelerationX: number;
  flipX: boolean;
  timestamp: number;
}

export class HypnotistCharacter extends Player {
  private movementHistory: MovementState[] = [];
  private readonly HISTORY_DURATION = 3000; // Store 3 seconds of movements
  private readonly FOLLOW_DELAY = 800; // Followers delay by 800ms
  private hypnotizedCharacters: Player[] = [];
  private isHypnotizing = false;
  private hypnotizeKey?: Phaser.Input.Keyboard.Key;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture = key.spritesheet.player,
    frame?: number,
  ) {
    super(scene, x, y, texture, frame);

    // Set tint to identify this character (purple for hypnosis)
    this.setTint(0xff44ff);

    // Add hypnotize key (R key)
    this.hypnotizeKey = this.scene.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.R,
    );
  }

  update() {
    super.update();

    // Record current movement state
    const currentTime = this.scene.time.now;
    this.movementHistory.push({
      x: this.x,
      y: this.y,
      velocityX: this.body.velocity.x,
      velocityY: this.body.velocity.y,
      accelerationX: this.body.acceleration.x,
      flipX: this.flipX,
      timestamp: currentTime,
    });

    // Remove old history entries
    this.movementHistory = this.movementHistory.filter(
      (state) => currentTime - state.timestamp < this.HISTORY_DURATION,
    );

    // Check for hypnotize key press
    if (
      this.hypnotizeKey &&
      Phaser.Input.Keyboard.JustDown(this.hypnotizeKey)
    ) {
      this.toggleHypnosis();
    }

    // Update hypnotized characters if active
    if (this.isHypnotizing) {
      this.updateHypnotizedCharacters();
    }
  }

  private toggleHypnosis() {
    this.isHypnotizing = !this.isHypnotizing;

    if (this.isHypnotizing) {
      // Visual feedback - glow effect
      this.setTint(0xffaaff);
      this.createHypnosisEffect();
    } else {
      // Return to normal tint
      this.setTint(0xff44ff);
    }
  }

  public addHypnotizedCharacter(character: Player) {
    if (!this.hypnotizedCharacters.includes(character)) {
      this.hypnotizedCharacters.push(character);
    }
  }

  public removeHypnotizedCharacter(character: Player) {
    const index = this.hypnotizedCharacters.indexOf(character);
    if (index > -1) {
      this.hypnotizedCharacters.splice(index, 1);
    }
  }

  private updateHypnotizedCharacters() {
    const currentTime = this.scene.time.now;
    const targetTime = currentTime - this.FOLLOW_DELAY;

    // Find the movement state from FOLLOW_DELAY ms ago
    let targetState: MovementState | null = null;
    let closestDiff = Infinity;

    for (const state of this.movementHistory) {
      const diff = Math.abs(state.timestamp - targetTime);
      if (diff < closestDiff) {
        closestDiff = diff;
        targetState = state;
      }
    }

    if (targetState) {
      // Apply the delayed movement to all hypnotized characters
      for (const character of this.hypnotizedCharacters) {
        if (character.body && character.active) {
          character.x = targetState.x;
          character.y = targetState.y;
          character.body.setVelocity(
            targetState.velocityX,
            targetState.velocityY,
          );
          character.setFlipX(targetState.flipX);

          // Visual indicator that character is hypnotized
          if (!character.tintTopLeft) {
            character.setTint(0xffccff);
          }
        }
      }
    }
  }

  private createHypnosisEffect() {
    // Create pulsing circles to indicate hypnosis is active
    const circle1 = this.scene.add.circle(this.x, this.y, 40, 0xff44ff, 0.3);
    const circle2 = this.scene.add.circle(this.x, this.y, 40, 0xff44ff, 0.3);

    this.scene.tweens.add({
      targets: circle1,
      scale: 3,
      alpha: 0,
      duration: 1000,
      repeat: -1,
    });

    this.scene.tweens.add({
      targets: circle2,
      scale: 3,
      alpha: 0,
      duration: 1000,
      delay: 500,
      repeat: -1,
    });

    // Store references to destroy later
    this.scene.time.delayedCall(3000, () => {
      circle1.destroy();
      circle2.destroy();
    });
  }

  public isHypnosisActive(): boolean {
    return this.isHypnotizing;
  }

  public getMovementHistory(): MovementState[] {
    return this.movementHistory;
  }
}
