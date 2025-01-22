import { promises as fs } from 'fs';
import { readPsd, writePsd, Psd, Layer, BlendMode, initializeCanvas } from 'ag-psd';
import * as path from 'path';
import { createCanvas, loadImage, Canvas } from 'canvas';
import { pipeline } from 'stream';

// Initialize canvas with proper canvas creation function
initializeCanvas((w: number, h: number) => {
    return createCanvas(w, h) as unknown as HTMLCanvasElement;
});

interface LinkedFile {
    id: string;
    name?: string;
    type?: string;
    data?: Uint8Array;
}

interface SmartObjectLayer extends Layer {
    type?: string;
    file?: string;
    name?: string;
    width?: number;
    height?: number;
    placedLayer?: any;
    top?: number;
    left?: number;
    bottom?: number;
    right?: number;
    blendMode?: BlendMode;
    opacity?: number;
    mask?: any;
    vectorMask?: any;
    effects?: any;
    clipping?: boolean;
    hidden?: boolean;
}

function isSmartObject(layer: SmartObjectLayer): boolean {
    return layer.type === 'smartObject' || layer.placedLayer != null;
}

function findInputLayerAndItsSmartObjects(layers: SmartObjectLayer[] | undefined): SmartObjectLayer[] {
    if (!layers) return [];
    
    for (const layer of layers) {
        if (layer.name === 'INPUT') {
            return [layer];
        }
        // Recursively search in children
        if (layer.children && layer.children.length > 0) {
            const found = findInputLayerAndItsSmartObjects(layer.children as SmartObjectLayer[]);
            if (found.length > 0) return found;
        }
    }
    
    return [];
}

function printDetailedLayerInfo(layer: SmartObjectLayer) {
    console.log('\nDetailed Layer Information:');
    console.log('Basic Properties:');
    console.log('- Name:', layer.name || 'Unnamed');
    console.log('- Position:', `top: ${layer.top}, left: ${layer.left}, bottom: ${layer.bottom}, right: ${layer.right}`);
    console.log('- Dimensions:', `${layer.width}x${layer.height}`);
    console.log('- Blend Mode:', layer.blendMode);
    console.log('- Opacity:', layer.opacity);
    console.log('- Is Hidden:', layer.hidden);
    console.log('- Is Clipping Mask:', layer.clipping);

    if (layer.mask) {
        console.log('\nMask Information:');
        console.log(JSON.stringify(layer.mask, null, 2));
    }

    if (layer.vectorMask) {
        console.log('\nVector Mask Information:');
        console.log(JSON.stringify(layer.vectorMask, null, 2));
    }

    if (layer.effects) {
        console.log('\nLayer Effects:');
        console.log(JSON.stringify(layer.effects, null, 2));
    }

    if (layer.placedLayer) {
        console.log('\nSmart Object Information:');
        const pl = layer.placedLayer;
        console.log('- ID:', pl.id);
        console.log('- Placed ID:', pl.placed);
        console.log('- Type:', pl.type);
        console.log('- Dimensions:', `${pl.width}x${pl.height}`);
        console.log('- Resolution:', `${pl.resolution.value} ${pl.resolution.units}`);
        
        if (pl.transform) {
            console.log('\nTransform Matrix:');
            console.log('- Raw Values:', pl.transform);
            // Calculate scale and rotation if needed
            const scaleX = Math.sqrt(pl.transform[0] * pl.transform[0] + pl.transform[1] * pl.transform[1]);
            const scaleY = Math.sqrt(pl.transform[2] * pl.transform[2] + pl.transform[3] * pl.transform[3]);
            console.log('- Approximate Scale:', `X: ${scaleX.toFixed(2)}%, Y: ${scaleY.toFixed(2)}%`);
        }

        if (pl.nonAffineTransform) {
            console.log('\nNon-Affine Transform:');
            console.log(pl.nonAffineTransform);
        }

        if (pl.warp) {
            console.log('\nWarp Information:');
            console.log('- Style:', pl.warp.style);
            console.log('- Value:', pl.warp.value);
            console.log('- Perspective:', pl.warp.perspective);
            console.log('- Bounds:', JSON.stringify(pl.warp.bounds, null, 2));
        }
    }
}

async function extractLinkedFiles(psd: Psd & { linkedFiles?: LinkedFile[] }) {
    if (!psd.linkedFiles || psd.linkedFiles.length === 0) {
        console.log('No linked files found in the PSD');
        return;
    }

    console.log(`\nFound ${psd.linkedFiles.length} linked files in PSD:`);
    
    // Create a directory for the extracted files if it doesn't exist
    const extractDir = 'extracted_files';
    try {
        await fs.mkdir(extractDir, { recursive: true });
    } catch (err) {
        console.log('Directory already exists');
    }

    // Extract each linked file
    for (const file of psd.linkedFiles) {
        console.log(`\nProcessing linked file:`);
        console.log('- ID:', file.id);
        console.log('- Name:', file.name);
        console.log('- Type:', file.type);
        console.log('- Has Data:', file.data ? 'Yes' : 'No');

        if (file.data) {
            // Create a safe filename from the original name or ID
            let filename = file.name ? 
                file.name.replace(/[^a-z0-9.-]/gi, '_') : 
                file.id.replace(/[^a-z0-9.-]/gi, '_');

            // Ensure we have the correct extension
            let extension = path.extname(filename);
            if (!extension) {
                if (file.type === 'png') {
                    extension = '.png';
                } else if (file.type === 'jpeg' || file.type === 'jpg') {
                    extension = '.jpg';
                } else if (file.type === '8BPB' || file.type === '8BPS') {
                    extension = '.psb';
                } else {
                    extension = '.raw';
                }
                filename = filename + extension;
            }

            const outputPath = path.join(extractDir, filename);
            await fs.writeFile(outputPath, file.data);
            console.log('Saved file to:', outputPath);
        }
    }
}

async function analyzePsbFile(filePath: string) {
    try {
        console.log(`\nAnalyzing PSB file: ${filePath}`);
        const psbBuffer = await fs.readFile(filePath);
        
        // Try to read it as a PSD/PSB file
        const psb = readPsd(psbBuffer, {
            skipLayerImageData: true,
            skipCompositeImageData: true,
            skipThumbnail: true,
            logMissingFeatures: true,
            useImageData: true
        });

        console.log('\nPSB File Information:');
        console.log('- Dimensions:', `${psb.width}x${psb.height}`);
        console.log('- Number of layers:', psb.children?.length ?? 0);
        console.log('- Color Mode:', psb.colorMode);
        console.log('- Bit Depth:', psb.bitsPerChannel);
        
        if (psb.children && psb.children.length > 0) {
            console.log('\nLayer Structure:');
            psb.children.forEach((layer: any, index: number) => {
                console.log(`\nLayer ${index + 1}:`);
                console.log('- Name:', layer.name || 'Unnamed');
                console.log('- Type:', layer.type || 'normal');
                console.log('- Blend Mode:', layer.blendMode);
                console.log('- Opacity:', layer.opacity);
                console.log('- Visible:', !layer.hidden);
                if (layer.width && layer.height) {
                    console.log('- Dimensions:', `${layer.width}x${layer.height}`);
                }
                if (layer.mask) {
                    console.log('- Has Layer Mask: Yes');
                }
                if (layer.vectorMask) {
                    console.log('- Has Vector Mask: Yes');
                }
                if (layer.effects) {
                    console.log('- Has Layer Effects: Yes');
                    console.log('  Effects:', Object.keys(layer.effects).join(', '));
                }
                if (layer.adjustments) {
                    console.log('- Has Adjustments: Yes');
                    console.log('  Adjustments:', Object.keys(layer.adjustments).join(', '));
                }
            });
        }

        if (psb.linkedFiles && psb.linkedFiles.length > 0) {
            console.log('\nLinked Files:');
            // Create a subdirectory for files extracted from this PSB
            const psbName = path.basename(filePath, '.psb');
            const extractDir = path.join('extracted_files', psbName + '_contents');
            try {
                await fs.mkdir(extractDir, { recursive: true });
            } catch (err) {
                console.log('Directory already exists');
            }

            for (const file of psb.linkedFiles) {
                console.log(`\nLinked File:`);
                console.log('- ID:', file.id);
                console.log('- Name:', file.name);
                console.log('- Type:', file.type);
                console.log('- Has Data:', file.data ? 'Yes' : 'No');

                if (file.data) {
                    // Create a safe filename
                    let filename = file.name ? 
                        file.name.replace(/[^a-z0-9.-]/gi, '_') : 
                        file.id.replace(/[^a-z0-9.-]/gi, '_');

                    // Ensure correct extension
                    let extension = path.extname(filename);
                    if (!extension) {
                        if (file.type === 'JPEG') {
                            extension = '.jpg';
                        } else if (file.type === 'png') {
                            extension = '.png';
                        } else {
                            extension = '.raw';
                        }
                        filename = filename + extension;
                    }

                    const outputPath = path.join(extractDir, filename);
                    await fs.writeFile(outputPath, file.data);
                    console.log('Saved embedded file to:', outputPath);
                }
            }
        }

    } catch (error) {
        console.error('Error analyzing PSB file:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
        }
    }
}

async function createNewPsbWithImage(templatePsbPath: string, newImagePath: string, outputPath: string) {
    try {
        console.log('\nCreating new PSB file...');
        console.log('Template PSB:', templatePsbPath);
        console.log('New Image:', newImagePath);
        
        // Read the template PSB
        const psbBuffer = await fs.readFile(templatePsbPath);
        const templatePsb = readPsd(psbBuffer, {
            skipLayerImageData: false,  // We need layer image data
            skipCompositeImageData: false,
            skipThumbnail: false,
        });

        // Read and process the new image
        const newImageBuffer = await fs.readFile(newImagePath);
        const newImage = await loadImage(newImagePath) as unknown as HTMLImageElement;
        
        // Create a canvas with the image dimensions
        const newCanvas = createCanvas(templatePsb.width, templatePsb.height) as unknown as HTMLCanvasElement;
        const ctx = newCanvas.getContext('2d')!;  // We know this won't be null
        ctx.drawImage(newImage, 0, 0, templatePsb.width, templatePsb.height);

        // Create a composite canvas for the entire PSB
        const compositeCanvas = createCanvas(templatePsb.width, templatePsb.height) as unknown as HTMLCanvasElement;
        const compositeCtx = compositeCanvas.getContext('2d')!;  // We know this won't be null
        
        // Create a new linked file entry
        if (templatePsb.linkedFiles && templatePsb.linkedFiles.length > 0) {
            const originalLinkedFile = templatePsb.linkedFiles[0];
            
            // Update the linked file with new data
            templatePsb.linkedFiles = [{
                ...originalLinkedFile,
                name: path.basename(newImagePath),
                type: path.extname(newImagePath).toLowerCase() === '.png' ? 'png' : 'JPEG',
                data: newImageBuffer,
                id: originalLinkedFile.id,
            }];

            console.log('\nUpdated linked file:');
            console.log('- Original name:', originalLinkedFile.name);
            console.log('- New name:', templatePsb.linkedFiles[0].name);
            console.log('- New type:', templatePsb.linkedFiles[0].type);
            console.log('- ID:', templatePsb.linkedFiles[0].id);
        }

        // Update layer data
        if (templatePsb.children && templatePsb.children.length > 0) {
            // Process each layer
            for (const layer of templatePsb.children) {
                // Draw this layer onto the composite canvas
                console.log(layer);
                if(layer.name === 'not now of course') {
                    layer.canvas = newCanvas;
                    compositeCtx.drawImage(newImage, 0, 0, templatePsb.width, templatePsb.height);
                } else {
                    if(layer.canvas) {
                        if (layer.left != null && layer.top != null) {
                            compositeCtx.drawImage(layer.canvas, layer.left, layer.top);
                        } else {
                            compositeCtx.drawImage(layer.canvas, 0, 0);
                        }
                    }
                }
            }
        }

        // Update the PSB's composite image data
        templatePsb.canvas = compositeCanvas;

        // Write the new PSB file
        console.log('\nWriting new PSB file...');
        const psbData = writePsd(templatePsb, {
            generateThumbnail: true,
            noBackground: true,
            invalidateTextLayers: true,
            psb: true,  // Ensure we're writing in PSB format
        });
        await fs.writeFile(outputPath, Buffer.from(psbData));
        
        console.log('Successfully created new PSB file:', outputPath);

    } catch (error) {
        console.error('Error creating new PSB file:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
    }
}

async function createNewPsdWithUpdatedPsb(originalPsdPath: string, newPsbPath: string, outputPath: string) {
    try {
        console.log('\nCreating new PSD file with updated PSB...');
        console.log('Original PSD:', originalPsdPath);
        console.log('New PSB:', newPsbPath);
        
        // Read the original PSD
        const psdBuffer = await fs.readFile(originalPsdPath);
        const psd = readPsd(psdBuffer, {
            skipLayerImageData: false,
            skipCompositeImageData: false,
            skipThumbnail: true,
        });

        // Read the new PSB
        const psbBuffer = await fs.readFile(newPsbPath);
        const psb = readPsd(psbBuffer, {
            skipLayerImageData: false,
            skipCompositeImageData: false,
            skipThumbnail: false,
        });

        // Update the linked file data
        if (psd.linkedFiles && psd.linkedFiles.length > 0) {
            // Find the PSB linked file and update its data
            for (let file of psd.linkedFiles) {
                if (file.type === '8BPB' || file.name?.endsWith('.psb')) {
                    file.data = psbBuffer;
                    console.log('Updated PSB linked file:', file.name);
                }
            }
        }

        for (const layer of psd.children ?? []) {
            async function outputLayer(layer: Layer, psb: Psd) {
                // Save the canvas to a file
                const fs = require('fs');
                const out = fs.createWriteStream(`./${layer.name}.png`);
                const stream = (layer.canvas as unknown as { createPNGStream: () => ReadableStream; }).createPNGStream();
                await pipeline(stream, out, () => {
                    console.log('The PNG file was created.');
                });
            }

            console.log('layer', layer);
            if(layer.children) {
                for (const child of layer.children) {
                    await outputLayer(child, psb);
                }
            }
            if(layer.canvas) {
                await outputLayer(layer, psb);
                // const canvasBuffer = layer.canvas.('image/png');
                // await fs.writeFile('input_layer.png', canvasBuffer);
                // console.log('Saved INPUT layer canvas to input_layer.png');
            }
        }

         // Create a composite canvas for the entire PSB
        const compositeCanvas = createCanvas(psd.width, psd.height) as unknown as HTMLCanvasElement;
        const compositeCtx = compositeCanvas.getContext('2d')!;  // We know this won't be null
        // Load and draw the image onto the composite canvas
        const image = await loadImage('1.png') as unknown as HTMLImageElement;
        compositeCtx.drawImage(image, 0, 0, psd.width, psd.height);
        psd.canvas = compositeCanvas;

            // Update layer data
        if (psd.children) {
            function drawLayer(layer: Layer, compositeCtx: CanvasRenderingContext2D) {
                if(!layer.canvas) {
                    return;
                }
                if (layer.placedLayer && layer.placedLayer.transform) {
                    drawPlacedLayerAffine(compositeCtx, layer);
                } else {
                    // fallback to layer.left/top or other logic
                    compositeCtx.drawImage(layer.canvas, layer.left || 0, layer.top || 0);
                }
            }
            // Process each layer
            for (const layer of psd.children) {
                // Draw this layer onto the composite canvas
                if(layer.name === 'INPUT') {
                    console.log('got canvas');
                    layer.canvas = psb.canvas;
                    drawLayer(layer, compositeCtx);
                }
                // if(layer.children) {
                //     for (const child of layer.children) {
                //         drawLayer(child, compositeCtx);
                //     }
                // }
                // if(layer.canvas) {
                //     drawLayer(layer, compositeCtx);
                // }
            }
        }

        // Update the PSB's composite image data
        psd.canvas = compositeCanvas;

        // write the canvas to png
        
        const out = (require('fs')).createWriteStream(`./output.png`);
        const stream = (psd.canvas as unknown as { createPNGStream: () => ReadableStream; }).createPNGStream();
        await pipeline(stream, out, () => {
            console.log('The PNG file was created.');
        });
        

        // Write the new PSD file
        console.log('\nWriting new PSD file...');
        const psdData = writePsd(psd, {
            generateThumbnail: true,
            noBackground: false,
            invalidateTextLayers: false,
            psb: false, // We're writing a PSD this time
        });
        await fs.writeFile(outputPath, Buffer.from(psdData));
        
        console.log('Successfully created new PSD file:', outputPath);

        // // now we're going to read in the new psd file and remove the composite image data
        // const psdBuffer2 = await fs.readFile(outputPath);
        // const psd2 = readPsd(psdBuffer2, {
        //     skipCompositeImageData: true,
        //     skipLayerImageData: false,
        //     skipLinkedFilesData: false,
        //     skipThumbnail: true,
        //     useImageData: true,
        // });
        // const psdData2 = writePsd(psd2, {
        //     generateThumbnail: false,
        //     noBackground: true,
        //     invalidateTextLayers: true,
        //     psb: false,
        // });
        // await fs.writeFile(outputPath, Buffer.from(psdData2));

    } catch (error) {
        console.error('Error creating new PSD file:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
    }
}



async function main() {
    try {
        // First extract all files
        const psdBuffer = await fs.readFile('1.psd');
        const psd: Psd & { linkedFiles?: LinkedFile[] } = readPsd(psdBuffer, { 
            skipLayerImageData: true,
            skipCompositeImageData: true,
            skipThumbnail: true,
            logMissingFeatures: true,
            useImageData: true,
        });
        await extractLinkedFiles(psd);

        // Then analyze the original PSB file
        const psbPath = path.join('extracted_files', '____1.psb');
        console.log('\n=== Analyzing Original PSB ===');
        await analyzePsbFile(psbPath);

        // Create a new PSB with the specified image
        const newPsbPath = path.join('extracted_files', '____1.new.psb');
        await createNewPsbWithImage(
            psbPath,
            '/Users/andy/repos/hackpsd/defender.jpg',
            newPsbPath
        );

        // Analyze the new PSB file
        console.log('\n=== Analyzing New PSB ===');
        await analyzePsbFile(newPsbPath);

        // Create a new PSD with the updated PSB
        console.log('\n=== Creating New PSD with Updated PSB ===');
        await createNewPsdWithUpdatedPsb(
            '1.psd',
            newPsbPath,
            '1.new.psd'
        );

    } catch (error) {
        console.error('Error processing files:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
    }
}

function drawPlacedLayerAffine(ctx: CanvasRenderingContext2D, layer: SmartObjectLayer) {
    // The corners from the layer.placedLayer.transform:
    // [x0, y0, x1, y1, x2, y2, x3, y3]
    const t = layer.placedLayer.transform;
    // The dimension of the actual layer.canvas in memory:
    const sourceWidth = layer.canvas!.width;
    const sourceHeight = layer.canvas!.height;

    // In your data, these corners are axis aligned:
    // top-left: t[0], t[1]
    // top-right: t[2], t[3]
    // bottom-left: t[6], t[7]
    // We assume no rotation or skew. Let's confirm:
    // If the top Y is the same across (t[1] == t[3]),
    // and the left X is the same across (t[0] == t[6]),
    // this means purely axis aligned.

    const finalLeft   = t[0]; // x0
    const finalTop    = t[1]; // y0
    const finalRight  = t[2]; // x1
    const finalBottom = t[7]; // y3

    const finalWidth  = finalRight - finalLeft;
    const finalHeight = finalBottom - finalTop;

    // If finalWidth < 0 or finalHeight < 0, handle flipping, but let's assume positive.

    const scaleX = finalWidth / sourceWidth;
    const scaleY = finalHeight / sourceHeight;

    ctx.save();
    // Move the origin to the top-left corner in final space
    ctx.translate(finalLeft, finalTop);
    // Scale so that the layer.canvas fits exactly in the bounding box
    ctx.scale(scaleX, scaleY);

    // Now draw at (0, 0) in *source* coordinates
    ctx.drawImage(layer.canvas!, 0, 0);

    ctx.restore();
}

main().catch(console.error);
