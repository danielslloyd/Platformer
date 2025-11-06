import Phaser from 'phaser';

import { key } from '../constants';
import { Player } from './Player';

export class NormalCharacter extends Player {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture = key.spritesheet.player,
    frame?: number,
  ) {
    super(scene, x, y, texture, frame);

    // Set tint to identify this character (green for normal)
    this.setTint(0x44ff44);
  }

  update() {
    super.update();
    // Normal character has no special abilities
  }
}
