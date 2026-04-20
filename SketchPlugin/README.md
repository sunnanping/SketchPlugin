# SketchPlugin

AI-powered sketch generation plugin for VSCode

## Features

- Generate multiple sketches from text, URL, image, or uploaded file
- Support for 4/6/9 grid layouts
- Iterate on existing sketches to refine results
- Preview, download, copy, and insert sketches into markdown/notes
- Configurable AI models and generation parameters

## Installation

1. Clone the repository
2. Open the project in VSCode
3. Run `npm install` to install dependencies
4. Run `npm run compile` to build the extension
5. Press `F5` to start debugging the extension

## Usage

1. Open the SketchPlugin view in the VSCode sidebar
2. Select an input source (Text, URL, Image, or Upload)
3. Enter your input content
4. Configure generation settings (grid size, style, etc.)
5. Click "Generate" to create sketches
6. Use the action buttons to download, copy, or insert sketches
7. Click "Iterate" to refine a selected sketch

## Configuration

Open VSCode settings and search for "SketchPlugin" to configure:

- AI models: Add and manage AI models
- Default parameters: Set default generation settings
- Output directory: Configure where to save downloaded sketches
- Auto save: Enable/disable auto saving of generated sketches

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT
