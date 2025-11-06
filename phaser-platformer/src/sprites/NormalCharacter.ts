import Phaser from 'phaser';

import { key } from '../constants';
import { Player } from './Player';

export class TimeSlowerCharacter extends Player {
  private readonly TIME_SLOW_DURATION = 1500; // Slow time for 1500ms (1.5 seconds)
  private readonly TIME_SLOW_SCALE = 0.3; // Slow to 30% speed
  private readonly COOLDOWN_DURATION = 3000; // 3 second cooldown
  private isTimeSlowed = false;
  private isOnCooldown = false;
  private timeSlowKey?: Phaser.Input.Keyboard.Key;
  private slowTimeEffect?: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture = key.spritesheet.player,
    frame?: number,
  ) {
    super(scene, x, y, texture, frame);

    // Set tint to identify this character (yellow/gold for time manipulation)
    this.setTint(0xffff44);

    // Add time slow key (Q key)
    this.timeSlowKey = this.scene.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.Q,
    );
  }

  update() {
    super.update();

    // Check for time slow key press
    if (
      this.timeSlowKey &&
      Phaser.Input.Keyboard.JustDown(this.timeSlowKey) &&
      !this.isTimeSlowed &&
      !this.isOnCooldown
    ) {
      this.activateTimeSlow();
    }
  }

  private activateTimeSlow() {
    this.isTimeSlowed = true;

    // Slow down physics time scale
    this.scene.physics.world.timeScale = 1 / this.TIME_SLOW_SCALE;

    // Visual feedback - create slow motion effect
    this.createSlowMotionEffect();

    // Flash the character
    this.setTint(0xffffaa);

    // Duration timer - restore normal time after duration
    this.scene.time.delayedCall(
      this.TIME_SLOW_DURATION * this.TIME_SLOW_SCALE,
      () => {
        this.deactivateTimeSlow();
      },
    );
  }

  private deactivateTimeSlow() {
    this.isTimeSlowed = false;

    // Restore normal physics time scale
    this.scene.physics.world.timeScale = 1;

    // Restore original tint
    this.setTint(0xffff44);

    // Remove visual effect
    if (this.slowTimeEffect) {
      this.slowTimeEffect.destroy();
      this.slowTimeEffect = undefined;
    }

    // Start cooldown
    this.isOnCooldown = true;
    this.scene.time.delayedCall(this.COOLDOWN_DURATION, () => {
      this.isOnCooldown = false;
    });
  }

  private createSlowMotionEffect() {
    // Create a pulsing overlay effect to show time is slowed
    this.slowTimeEffect = this.scene.add.graphics();
    this.slowTimeEffect.setDepth(100);

    const updateEffect = () => {
      if (!this.slowTimeEffect || !this.isTimeSlowed) return;

      this.slowTimeEffect.clear();

      // Draw a yellowish overlay around the character
      const alpha = 0.2 + Math.sin(this.scene.time.now * 0.01) * 0.1;
      this.slowTimeEffect.fillStyle(0xffff00, alpha);
      this.slowTimeEffect.fillCircle(this.x, this.y, 50);

      // Draw expanding rings
      const ringRadius =
        30 + ((this.scene.time.now * 0.1) % 40) * this.TIME_SLOW_SCALE;
      this.slowTimeEffect.lineStyle(2, 0xffff00, 0.5);
      this.slowTimeEffect.strokeCircle(this.x, this.y, ringRadius);
    };

    // Update effect each frame while active
    const effectTimer = this.scene.time.addEvent({
      delay: 16,
      callback: updateEffect,
      loop: true,
    });

    // Clean up timer when time slow ends
    this.scene.time.delayedCall(
      this.TIME_SLOW_DURATION * this.TIME_SLOW_SCALE,
      () => {
        effectTimer.remove();
        if (this.slowTimeEffect) {
          this.slowTimeEffect.destroy();
          this.slowTimeEffect = undefined;
        }
      },
    );
  }

  public isTimeSlowActive(): boolean {
    return this.isTimeSlowed;
  }

  public isOnCooldownStatus(): boolean {
    return this.isOnCooldown;
  }
}

// Keep NormalCharacter as an alias for backwards compatibility
export const NormalCharacter = TimeSlowerCharacter;
