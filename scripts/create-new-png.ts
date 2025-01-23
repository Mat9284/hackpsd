#!/usr/bin/env node

import { createNewPngWithUpdatedImage } from '../src/main.js';
import path from 'path';

async function main() {
    const frameNumber = parseInt(process.argv[2], 10);
    const inputImagePath = process.argv[3];
    const outputDir = process.argv[4] || 'outputs';

    if (isNaN(frameNumber) || !inputImagePath) {
        console.error('Usage: create-new-png <frame-number> <input-image-path> [output-directory]');
        console.error('Example: create-new-png 1 inputs/image.png outputs');
        process.exit(1);
    }

    try {
        const outputPath = path.join(outputDir, `${Date.now()}.png`);
        console.log(`Creating new PNG from frame ${frameNumber} with image ${inputImagePath}`);
        console.log(`Output will be saved to: ${outputPath}`);
        
        await createNewPngWithUpdatedImage(
            `frames/${frameNumber}.psd`,
            inputImagePath,
            outputPath
        );

    } catch (error) {
        console.error('Error creating PNG:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
        process.exit(1);
    }
}

main().catch(console.error); 