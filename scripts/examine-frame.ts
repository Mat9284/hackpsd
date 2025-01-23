#!/usr/bin/env node

import { readPsd } from 'ag-psd';
import { promises as fs } from 'fs';
import { printDetailedLayerInfo } from '../src/main.js';

async function examineFrame(frameNumber: number) {
    try {
        const framePath = `frames/${frameNumber}.psd`;
        console.log(`Examining frame ${frameNumber} at ${framePath}`);
        
        // Read the PSD file
        const psdBuffer = await fs.readFile(framePath);
        const psd = readPsd(psdBuffer, {
            skipLayerImageData: true,
            skipCompositeImageData: true,
            skipThumbnail: true,
            logMissingFeatures: true,
            useImageData: true
        });

        // Print basic PSD info
        console.log('\nPSD File Information:');
        console.log(`Dimensions: ${psd.width}x${psd.height}`);
        console.log(`Number of layers: ${psd.children?.length ?? 0}`);
        console.log(`Color Mode: ${psd.colorMode}`);
        console.log(`Bits Per Channel: ${psd.bitsPerChannel}`);

        // Examine each layer
        if (psd.children && psd.children.length > 0) {
            psd.children.forEach((layer: any, index: number) => {
                console.log(`\n=== Layer ${index + 1} ===`);
                printDetailedLayerInfo(layer);
            });
        }

    } catch (error) {
        console.error('Error examining frame:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
        process.exit(1);
    }
}

// Get frame number from command line arguments
const frameNumber = parseInt(process.argv[2], 10);
if (isNaN(frameNumber)) {
    console.error('Please provide a valid frame number as an argument');
    process.exit(1);
}

examineFrame(frameNumber).catch(console.error); 