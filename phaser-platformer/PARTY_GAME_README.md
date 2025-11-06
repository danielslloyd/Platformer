# Time Party Platformer

A unique three-character party platformer game with time manipulation mechanics!

## Game Overview

This game is based on the open-source [phaser-platformer](https://github.com/remarkablegames/phaser-platformer) template. It features three characters that must all survive and reach the goal together, each with unique time-based abilities.

## Characters

### 1. Time Reverser (Blue Character)

- **Ability**: Jump backwards in time
- **Key**: Press `E` to rewind 500 milliseconds
- **Mechanic**: Instantly returns to position and momentum from 500ms ago
- **Use Case**: Perfect for dodging swinging obstacles or timing-based hazards where the timing would be otherwise impossible

### 2. Hypnotist (Purple/Magenta Character)

- **Ability**: Hypnotize other characters to follow movements
- **Key**: Press `R` to toggle hypnosis mode
- **Mechanic**: When active, other characters mirror the hypnotist's movements with an 800ms delay
- **Use Case**: Synchronize all characters' movements to navigate complex sequences

### 3. Normal Character (Green Character)

- **Ability**: None - standard platformer controls
- **Use Case**: Basic platforming without special mechanics

## Controls

### General Controls

- **WASD** or **Arrow Keys**: Move character
- **Space/W/Up**: Jump
- **Tab**: Switch between characters
- **E**: Time Reverser ability (when that character is active)
- **R**: Hypnotist ability (when that character is active)

### Objective

Get all three characters to the green goal area on the right side of the map. If any character dies (falls off map or hits spikes), the level restarts.

## Technical Details

### Time Reversal Implementation

- Stores 2 seconds of position and velocity history
- Records state every frame
- On activation, finds the closest state from 500ms ago
- Restores both position and momentum for realistic physics

### Hypnosis Implementation

- Records 3 seconds of movement history
- Tracks position, velocity, acceleration, and sprite orientation
- Replays movements with 800ms delay to other characters
- Visual feedback shows when hypnosis is active

### Architecture

Built with:

- **Phaser 3.90.0** - Game framework
- **TypeScript** - Type-safe development
- **Vite** - Fast build tool
- **Arcade Physics** - 2D physics engine

## Project Structure

```
src/
├── sprites/
│   ├── Player.ts                  # Base player class
│   ├── TimeReverserCharacter.ts   # Time reversal ability
│   ├── HypnotistCharacter.ts      # Hypnosis ability
│   └── NormalCharacter.ts         # Standard character
├── scenes/
│   ├── Boot.ts                    # Asset loading
│   ├── Main.tsx                   # Original single-player scene
│   └── PartyGame.ts               # New three-character scene
└── ...
```

## Development

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm start
```

Open http://localhost:5173 in your browser.

### Build for Production

```bash
npm run build
```

### Type Check

```bash
npm run lint:tsc
```

## Game Design Philosophy

The game is designed around timing-based challenges that would be difficult or impossible without the special abilities:

1. **Swinging Obstacles**: Use Time Reverser to dodge when timing is off
2. **Sequential Puzzles**: Use Hypnotist to synchronize all characters
3. **Complex Navigation**: Switch between characters to navigate each through dangerous sections

All three characters must survive, creating a puzzle element where you must plan routes for all characters, not just one.

## Future Enhancements

Potential improvements:

- Custom levels with moving platforms and swinging obstacles
- More character abilities (slow time, teleport swap, etc.)
- Checkpoint system for long levels
- Visual trails showing time reversal and hypnosis paths
- Score based on time and ability usage

## Credits

- Base template: [phaser-platformer](https://github.com/remarkablegames/phaser-platformer) by remarkablegames
- Phaser framework: [Phaser.io](https://phaser.io/)
- Tileset: 0x72 industrial tileset
