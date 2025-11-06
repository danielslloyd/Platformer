import Phaser from 'phaser';

import {
  key,
  Tile,
  TilemapLayer,
  TilemapObject,
  TILESET_NAME,
} from '../constants';
import { TileMarker } from '../graphics';
import {
  HypnotistCharacter,
  Player,
  TimeReverserCharacter,
  TimeSlowerCharacter,
} from '../sprites';

export class PartyGame extends Phaser.Scene {
  private groundLayer!: Phaser.Tilemaps.TilemapLayer;
  private characters: Player[] = [];
  private timeReverser!: TimeReverserCharacter;
  private hypnotist!: HypnotistCharacter;
  private timeSlower!: TimeSlowerCharacter;
  private activeCharacterIndex = 0;
  private spikeGroup!: Phaser.Physics.Arcade.StaticGroup;
  private tileMarker!: Phaser.GameObjects.Graphics;
  private switchKey?: Phaser.Input.Keyboard.Key;
  private helpText?: Phaser.GameObjects.Text;
  private levelComplete = false;
  private goalObject?: Phaser.GameObjects.Rectangle;

  constructor() {
    super('PartyGame');
  }

  create() {
    this.levelComplete = false;
    this.activeCharacterIndex = 0;

    const map = this.make.tilemap({ key: key.tilemap.platformer });
    const tileset = map.addTilesetImage(TILESET_NAME, key.image.tiles)!;

    map.createLayer(TilemapLayer.Background, tileset);
    this.groundLayer = map.createLayer(TilemapLayer.Ground, tileset)!;
    map.createLayer(TilemapLayer.Foreground, tileset);

    // Find spawn points for all three characters
    const spawnPoints =
      map.filterObjects(
        TilemapLayer.Objects,
        ({ name }) => name === TilemapObject.SpawnPoint,
      ) || [];

    const spawnX = spawnPoints[0]?.x || 100;
    const spawnY = spawnPoints[0]?.y || 100;

    // Create three characters at slightly different positions
    this.timeReverser = new TimeReverserCharacter(
      this,
      spawnX,
      spawnY,
      key.spritesheet.player,
    );
    this.hypnotist = new HypnotistCharacter(
      this,
      spawnX + 40,
      spawnY,
      key.spritesheet.player,
    );
    this.timeSlower = new TimeSlowerCharacter(
      this,
      spawnX + 80,
      spawnY,
      key.spritesheet.player,
    );

    this.characters = [this.timeReverser, this.hypnotist, this.timeSlower];

    // Enable hypnosis - hypnotist can control the other two
    this.hypnotist.addHypnotizedCharacter(this.timeReverser);
    this.hypnotist.addHypnotizedCharacter(this.timeSlower);

    // Set collision for ground
    this.groundLayer.setCollisionByProperty({ collides: true });

    // Add colliders for all characters
    for (const character of this.characters) {
      this.physics.world.addCollider(character, this.groundLayer);
    }

    // Setup spikes
    this.setupSpikes();

    // Create a goal area (right side of the map)
    const goalX = map.widthInPixels - 100;
    const goalY = map.heightInPixels / 2;
    this.goalObject = this.add.rectangle(goalX, goalY, 50, 100, 0x00ff00, 0.3);
    this.physics.add.existing(this.goalObject);

    // Camera follows active character
    this.cameras.main.startFollow(this.characters[this.activeCharacterIndex]);
    this.cameras.main.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    // Add character switching key (Tab)
    this.switchKey = this.input.keyboard?.addKey(
      Phaser.Input.Keyboard.KeyCodes.TAB,
    );

    this.tileMarker = new TileMarker(this, map, this.groundLayer);

    // Add help text
    this.createHelpText();

    // Highlight active character
    this.updateActiveCharacter();
  }

  private setupSpikes() {
    this.spikeGroup = this.physics.add.staticGroup();
    this.groundLayer.forEachTile((tile) => {
      if (tile.index === Tile.Spike) {
        const spike = this.spikeGroup.create(
          tile.getCenterX(),
          tile.getCenterY(),
          key.image.spike,
        );

        spike.rotation = tile.rotation;
        if (spike.angle === 0) {
          spike.body.setSize(32, 6).setOffset(0, 26);
        } else if (spike.angle === -90) {
          spike.body.setSize(6, 32).setOffset(26, 0);
        } else if (spike.angle === 90) {
          spike.body.setSize(6, 32).setOffset(0, 0);
        }

        this.groundLayer.removeTileAt(tile.x, tile.y);
      }
    });
  }

  private createHelpText() {
    this.helpText = this.add
      .text(16, 16, this.getHelpMessage(), {
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#000000',
        padding: { x: 10, y: 10 },
      })
      .setScrollFactor(0)
      .setDepth(1000);
  }

  private getHelpMessage(): string {
    const activeChar = this.characters[this.activeCharacterIndex];
    let charName = 'Time Slower';
    let ability = 'Press Q to slow time for 1.5s (3s cooldown)';

    if (activeChar === this.timeReverser) {
      charName = 'Time Reverser';
      ability = 'Press E to jump back 500ms';
    } else if (activeChar === this.hypnotist) {
      charName = 'Hypnotist';
      ability = 'Press R to make others follow with 800ms delay';
    } else if (activeChar === this.timeSlower) {
      charName = 'Time Slower';
      ability = 'Press Q to slow time for 1.5s (3s cooldown)';
    }

    return `TAB: Switch Character | WASD/Arrows: Move | Space: Jump
Active: ${charName} (${this.activeCharacterIndex + 1}/3)
Ability: ${ability}
Goal: Get all 3 characters to the green goal area!`;
  }

  private updateActiveCharacter() {
    // Dim all characters
    for (let i = 0; i < this.characters.length; i++) {
      const char = this.characters[i];
      if (i === this.activeCharacterIndex) {
        // Active character - full brightness with scale pulse
        char.setAlpha(1.0);
        char.setScale(1.1);
      } else {
        // Inactive characters - dimmed
        char.setAlpha(0.6);
        char.setScale(1.0);
      }
    }

    // Update camera
    this.cameras.main.startFollow(this.characters[this.activeCharacterIndex]);

    // Update help text
    if (this.helpText) {
      this.helpText.setText(this.getHelpMessage());
    }
  }

  update() {
    if (this.levelComplete) {
      return;
    }

    // Update all characters
    for (const character of this.characters) {
      if (character === this.characters[this.activeCharacterIndex]) {
        // Only update the active character with player input
        character.update();
      } else {
        // Non-active characters still need physics updates but no input
        // Update animations based on velocity
        if (character.body.velocity.x !== 0) {
          character.anims.play('PlayerRun', true);
        } else {
          character.anims.play('PlayerIdle', true);
        }
      }
    }

    this.tileMarker.update();

    // Check for character switching
    if (this.switchKey && Phaser.Input.Keyboard.JustDown(this.switchKey)) {
      this.activeCharacterIndex =
        (this.activeCharacterIndex + 1) % this.characters.length;
      this.updateActiveCharacter();
    }

    // Check if any character died
    for (const character of this.characters) {
      if (
        character.y > this.groundLayer.height ||
        this.physics.world.overlap(character, this.spikeGroup)
      ) {
        this.handleDeath();
        return;
      }
    }

    // Check if all characters reached the goal
    if (this.goalObject) {
      let allAtGoal = true;
      for (const character of this.characters) {
        const distance = Phaser.Math.Distance.Between(
          character.x,
          character.y,
          this.goalObject.x,
          this.goalObject.y,
        );
        if (distance > 80) {
          allAtGoal = false;
          break;
        }
      }

      if (allAtGoal) {
        this.handleVictory();
      }
    }
  }

  private handleDeath() {
    this.levelComplete = true;

    this.cameras.main.shake(100, 0.05);
    this.cameras.main.fade(250, 255, 0, 0);

    // Freeze all characters
    for (const character of this.characters) {
      character.freeze();
    }

    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.restart();
    });
  }

  private handleVictory() {
    this.levelComplete = true;

    // Flash green
    this.cameras.main.flash(500, 0, 255, 0);

    // Show victory text
    this.add
      .text(
        this.cameras.main.centerX,
        this.cameras.main.centerY,
        'LEVEL COMPLETE!\nAll Characters Survived!',
        {
          fontSize: '48px',
          color: '#00ff00',
          backgroundColor: '#000000',
          padding: { x: 20, y: 20 },
          align: 'center',
        },
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2000);

    // Freeze all characters
    for (const character of this.characters) {
      character.freeze();
    }

    // Restart after delay
    this.time.delayedCall(3000, () => {
      this.scene.restart();
    });
  }
}
